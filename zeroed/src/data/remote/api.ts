// The online version of every write: Supabase Auth plus the RPCs in
// supabase/migrations. Same names and inputs as ../local.ts. Expense saves,
// deletes and comments fall back to the device when offline and replay later.
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { AppState, Platform } from 'react-native';
import * as local from '../local';
import { ApiError, type ExpenseInput } from '../local';
import { getState, update, type OutboxOp } from '../store';
import type { FoundPerson, FriendRequest, GroupType, ReportReason, ID, PayHandles, PersonInput } from '../types';
import { base64ToBytes } from '@/lib/base64';
import { currentPushToken, enablePush } from '@/lib/push';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from './client';
import { endSession, pull, pullSoon } from './sync';

WebBrowser.maybeCompleteAuthSession();
const sb = () => supabase!;

/** Postgres and Auth messages, made readable. */
function friendly(msg: string) {
  const m = msg.replace(/^.*?: /, '');
  if (/Invalid login credentials/i.test(msg)) return 'That email and password do not match.';
  if (/Email not confirmed/i.test(msg)) return 'Confirm your email first. Check your inbox for the link.';
  if (/User already registered/i.test(msg)) return 'That email already has an account. Log in instead.';
  if (/Password should be/i.test(msg)) return 'Use a password of at least 8 characters.';
  if (/rate limit/i.test(msg)) return 'Too many tries. Wait a minute and try again.';
  return m.charAt(0).toUpperCase() + m.slice(1);
}
const isOffline = (e: unknown) => /Failed to fetch|Network request failed|NetworkError|fetch failed/i.test(String((e as Error)?.message ?? e));

async function call<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await sb().rpc(fn, args);
  if (error) throw new ApiError(friendly(error.message));
  return data as T;
}
/** After a write: refresh, but the write already worked, so a slow or failed refresh never turns it into an error. */
async function after<T>(p: Promise<T>): Promise<T> { const v = await p; await pull().catch(() => {}); return v; }

/** Where Supabase sends people back to after email links and OAuth. */
export const redirectTo = (path: string) =>
  Platform.OS === 'web' ? `${globalThis.location?.origin ?? ''}${path}` : Linking.createURL(path);

// ---------------------------------------------------------------- session

/** After any sign-in: make or claim the profile (confirmed email only), then load data. */
export async function finishSignIn() {
  const { data: { user } } = await sb().auth.getUser();
  if (!user) return;
  const meta = (user.user_metadata ?? {}) as { name?: string; full_name?: string; currency?: string };
  const pid = await call<string>('claim_profile', { display_name: meta.name ?? meta.full_name ?? '', currency: meta.currency ?? 'PKR' });
  update((s) => ({ ...s, guest: !!user.is_anonymous }));
  // Send anything saved offline even if this first refresh fails: the queue must not wait for the next one.
  await pull().catch(() => {});
  if (getState().me !== pid) {
    // The first refresh failed or is slow (weak connection): still sign in with your own profile;
    // everything else arrives with the next refresh, at most 30 seconds away.
    const { data: p } = await sb().from('profiles').select('*').eq('id', pid).maybeSingle();
    update((s) => ({ ...s, me: pid, profiles: p ? { ...s.profiles, [pid]: {
      id: pid, name: String(p.name), email: p.email ?? undefined, phone: p.phone ?? undefined, status: p.status,
      defaultCurrency: String(p.default_currency), payHandles: p.pay_handles ?? {}, username: p.username ?? undefined, avatarPath: p.avatar_path ?? undefined,
    } } : s.profiles[pid] ? s.profiles : { ...s.profiles, [pid]: {
      id: pid, name: meta.name ?? meta.full_name ?? 'You', status: 'active', defaultCurrency: meta.currency ?? 'PKR' } } }));
    pullSoon(2000);
  }
  await flush();
  enablePush(false, registerDevice).catch(() => {}); // only if notifications are already allowed; never asks here
}

export async function signInDemo() { throw new ApiError('Demo data is only in the offline build.'); }

export async function signUp(p: { name: string; email: string; currency: string; password?: string }): Promise<string> {
  if (!p.name.trim()) throw new ApiError('Enter your name');
  if ((p.password ?? '').length < 8) throw new ApiError('Use a password of at least 8 characters.');
  const { data, error } = await sb().auth.signUp({
    email: p.email.trim(), password: p.password!,
    options: { data: { name: p.name.trim(), currency: p.currency }, emailRedirectTo: redirectTo('/auth-callback?from=email') },
  });
  if (error) throw new ApiError(friendly(error.message));
  if (!data.session) return 'confirm-email';
  await finishSignIn();
  return getState().me ?? '';
}

/** No email, no password: a real login kept on this device, saved later with saveAccount. */
export async function signInAsGuest(p: { name: string; currency: string }) {
  const { error } = await sb().auth.signInAnonymously({ options: { data: { name: p.name.trim(), currency: p.currency } } });
  if (error) throw new ApiError(friendly(error.message));
  await finishSignIn();
}

/** A guest adds an email and password and keeps every group and expense. */
export async function saveAccount(email: string, password: string) {
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) throw new ApiError('Enter a valid email');
  if (password.length < 8) throw new ApiError('Use a password of at least 8 characters.');
  const { error: e1 } = await sb().auth.updateUser({ email: email.trim() }, { emailRedirectTo: redirectTo('/auth-callback?from=email') });
  if (e1) throw new ApiError(/already been registered|already registered|exists/i.test(e1.message) ? 'That email already has an account. Log out of the guest account first, then log in.' : friendly(e1.message));
  const { data: { user } } = await sb().auth.getUser();
  if (!user?.email_confirmed_at) return 'confirm-email';
  const { error: e2 } = await sb().auth.updateUser({ password });
  if (e2) throw new ApiError(friendly(e2.message));
  await sb().auth.refreshSession();
  await call('attach_email');
  update((s) => ({ ...s, guest: false }));
  await pull();
  return 'saved';
}

export async function signIn(email: string, password?: string) {
  const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password: password ?? '' });
  if (error) throw new ApiError(friendly(error.message));
  await finishSignIn();
}

export async function signInWithProvider(provider: 'google' | 'apple') {
  if (provider === 'apple' && Platform.OS === 'ios') {
    const cred = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL] });
    if (!cred.identityToken) throw new ApiError('Apple did not return a sign-in token.');
    const { error } = await sb().auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken });
    if (error) throw new ApiError(friendly(error.message));
    await finishSignIn();
    return;
  }
  const redirect = redirectTo('/auth-callback');
  if (Platform.OS === 'web') {
    const { error } = await sb().auth.signInWithOAuth({ provider, options: { redirectTo: redirect } });
    if (error) throw new ApiError(friendly(error.message));
    return; // the browser leaves for the provider and comes back to /auth-callback
  }
  const { data, error } = await sb().auth.signInWithOAuth({ provider, options: { redirectTo: redirect, skipBrowserRedirect: true } });
  if (error) throw new ApiError(friendly(error.message));
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirect);
  if (res.type !== 'success') return;
  await handleAuthUrl(res.url);
}

/**
 * Email confirmation, password reset and OAuth all come back with ?code= (PKCE).
 * 'confirmed': the link worked (the email is confirmed) but was opened somewhere
 * other than where sign-up started, like the phone's browser instead of the app,
 * so there is no sign-in to finish here: the person logs in where they signed up.
 */
export async function handleAuthUrl(url: string): Promise<'signed-in' | 'confirmed'> {
  const code = new URL(url).searchParams.get('code');
  const err = new URL(url).searchParams.get('error_description');
  if (err) throw new ApiError(err);
  if (code) {
    const { error } = await sb().auth.exchangeCodeForSession(code);
    if (error && !/already used|invalid flow state|code verifier/i.test(error.message)) throw new ApiError(friendly(error.message));
  }
  const { data: { session } } = await sb().auth.getSession();
  if (!session) return 'confirmed';
  await finishSignIn();
  return 'signed-in';
}

export async function requestPasswordReset(email: string) {
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) throw new ApiError('Enter a valid email');
  const { error } = await sb().auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectTo('/new-password') });
  if (error) throw new ApiError(friendly(error.message));
}

export async function setNewPassword(password: string) {
  if (password.length < 8) throw new ApiError('Use a password of at least 8 characters.');
  const { error } = await sb().auth.updateUser({ password });
  if (error) throw new ApiError(friendly(error.message));
}

export async function signOut(everywhere = false) {
  await atMost(forgetThisDevice()); // no more notifications for this account on this phone
  endSession();
  await sb().auth.signOut({ scope: everywhere ? 'global' : 'local' });
  endSession(); // and any pull that began during the sign-out
  update((s) => ({ ...s, me: null, guest: false, outbox: [] }));
}

export async function deleteAccount() {
  await atMost(removeAllPhotos(), 8000); // while still signed in: only the owner may delete them
  await atMost(forgetThisDevice());
  const { error } = await sb().functions.invoke('delete-account', { body: {} });
  if (error) throw new ApiError('Could not delete the account. Try again.');
  endSession();
  await sb().auth.signOut({ scope: 'local' }).catch(() => {});
  endSession();
  update((s) => ({ ...s, me: null, guest: false, outbox: [] }));
}

export async function updateProfile(patch: { name?: string; defaultCurrency?: string; payHandles?: PayHandles }) {
  if (patch.name !== undefined && !patch.name.trim()) throw new ApiError('Your name cannot be empty');
  if (patch.payHandles) local.validateHandles(patch.payHandles);
  const row: Record<string, unknown> = {};
  if (patch.name !== undefined) row.name = patch.name.trim();
  if (patch.defaultCurrency) row.default_currency = patch.defaultCurrency;
  if (patch.payHandles) row.pay_handles = patch.payHandles;
  const { error } = await sb().from('profiles').update(row).eq('id', getState().me!);
  if (error) throw new ApiError(friendly(error.message));
  await local.updateProfile(patch); // show it now; the next pull confirms it
}

export const setTheme = local.setTheme; // a per-device choice
export async function markActivityRead() {
  await local.markActivityRead();
  sb().from('profiles').update({ activity_read_at: new Date().toISOString() }).eq('id', getState().me!).then(() => {});
}
export async function resetDemo() { await pull(); }

// ---------------------------------------------------------------- friends and photos

const photoUrl = (path?: unknown) => (path ? sb().storage.from('avatars').getPublicUrl(String(path)).data.publicUrl : undefined);

export async function setUsername(username: string) {
  await call('set_username', { p_username: username });
  await pull().catch(() => {});
}

export async function findPerson(handle: string): Promise<FoundPerson | null> {
  const rows = await call<{ id: string; name: string; username: string | null; avatar_path: string | null; is_friend: boolean; request: string | null }[]>('find_person', { p_handle: handle });
  const r = rows?.[0];
  return r ? { id: r.id, name: r.name, username: r.username ?? undefined, avatarUrl: photoUrl(r.avatar_path), isFriend: r.is_friend, request: (r.request as FoundPerson['request']) ?? null } : null;
}

export async function sendFriendRequest(id: ID): Promise<'sent' | 'friends'> {
  const r = await call<'sent' | 'friends'>('send_friend_request', { p_to: id });
  await pull().catch(() => {});
  return r;
}

export async function respondFriendRequest(id: ID, accept: boolean) {
  await call('respond_friend_request', { p_request: id, p_accept: accept });
  await pull().catch(() => {});
}

export async function myFriendRequests(): Promise<FriendRequest[]> {
  const rows = await call<{ id: string; direction: string; person: string; name: string; username: string | null; avatar_path: string | null; created_at: string }[]>('my_friend_requests');
  return (rows ?? []).map((r) => ({ id: r.id, direction: r.direction as FriendRequest['direction'], person: r.person, name: r.name,
    username: r.username ?? undefined, avatarUrl: photoUrl(r.avatar_path), createdAt: r.created_at }));
}

/** A square JPEG (base64), saved under the person's own folder; the old photo is removed. */
export async function uploadAvatar(base64: string) {
  const { data: { user } } = await sb().auth.getUser();
  if (!user) throw new ApiError('Sign in first');
  const path = `${user.id}/${Date.now()}.jpg`;
  const bytes = base64ToBytes(base64);
  const { error } = await sb().storage.from('avatars').upload(path, bytes.buffer as ArrayBuffer, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new ApiError(/exceeded|too large|size/i.test(error.message) ? 'That photo is too big. Try another.' : friendly(error.message));
  const old = getState().profiles[getState().me!]?.avatarPath;
  const { error: e2 } = await sb().from('profiles').update({ avatar_path: path }).eq('id', getState().me!);
  if (e2) throw new ApiError(friendly(e2.message));
  if (old && old !== path) sb().storage.from('avatars').remove([old]).then(() => {}, () => {});
  await pull().catch(() => {});
}

/** A receipt photo (JPEG, base64) into the private receipts store; returns its path for the expense. */
export async function uploadReceipt(base64: string): Promise<string> {
  const { data: { user } } = await sb().auth.getUser();
  if (!user) throw new ApiError('Sign in first');
  const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
  const bytes = base64ToBytes(base64);
  const { error } = await sb().storage.from('receipts').upload(path, bytes.buffer as ArrayBuffer, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new ApiError(/exceeded|too large|size/i.test(error.message) ? 'That photo is too big. Try another.' : 'Could not upload the receipt. Check your connection and try again.');
  return path;
}

/** A link to look at a receipt, valid for an hour; only people in the expense can get one. */
export async function receiptUrl(path: string): Promise<string | null> {
  const { data } = await sb().storage.from('receipts').createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

export async function removeAvatar() {
  const old = getState().profiles[getState().me!]?.avatarPath;
  const { error } = await sb().from('profiles').update({ avatar_path: null }).eq('id', getState().me!);
  if (error) throw new ApiError(friendly(error.message));
  if (old) await sb().storage.from('avatars').remove([old]).catch(() => {});
  await pull().catch(() => {});
}

export async function removeFriend(other: ID) { await after(call('remove_friend', { p_other: other })); }
export async function blockUser(other: ID) {
  await call('block_user', { p_other: other });
  update((s) => ({ ...s, blocked: [...new Set([...(s.blocked ?? []), other])] })); // hide at once; the pull confirms
  await pull().catch(() => {});
}
export async function unblockUser(other: ID) {
  await call('unblock_user', { p_other: other });
  update((s) => ({ ...s, blocked: (s.blocked ?? []).filter((x) => x !== other) }));
  await pull().catch(() => {});
}
/** Store this phone's notification address for the signed-in person. */
export async function registerDevice(token: string, platform: string) { await call('register_device', { p_token: token, p_platform: platform }); }
/** Clean-up that must never hold up signing out or deleting: give up after `ms`. */
const atMost = (work: Promise<unknown>, ms = 5000) => Promise.race([work.catch(() => {}), new Promise((r) => setTimeout(r, ms))]);

async function forgetThisDevice() {
  const t = currentPushToken();
  if (t) await call('forget_device', { p_token: t }).catch(() => {});
}

export async function sendReminder(to: ID, message: string) { await call('send_reminder', { p_to: to, p_message: message }); }

export async function myBlocks(): Promise<{ id: ID; name: string; username?: string; avatarUrl?: string }[]> {
  const rows = await call<{ id: string; name: string; username: string | null; avatar_path: string | null }[]>('my_blocks');
  return (rows ?? []).map((r) => ({ id: r.id, name: r.name, username: r.username ?? undefined, avatarUrl: photoUrl(r.avatar_path) }));
}
export async function reportUser(other: ID, reason: ReportReason, details?: string) {
  await call('report_user', { p_other: other, p_reason: reason, p_details: details?.trim() || null });
}

/** Account deletion: remove every file in the person's photo folder. */
async function removeAllPhotos() {
  const { data: { user } } = await sb().auth.getUser();
  if (!user) return;
  const { data } = await sb().storage.from('avatars').list(user.id);
  const paths = (data ?? []).map((f) => `${user.id}/${f.name}`);
  if (paths.length) await sb().storage.from('avatars').remove(paths);
}

// ---------------------------------------------------------------- people and groups

const invite = (personId: ID, groupId?: ID) => { sb().functions.invoke('invite', { body: { person_id: personId, group_id: groupId ?? null } }).catch(() => {}); };

export async function addFriend(p: PersonInput) {
  const id = await after(call<string>('add_friend', { p_name: p.name, p_email: p.email?.trim() || null, p_phone: p.phone?.trim() || null }));
  if (p.email?.trim()) invite(id);
  return id;
}

export async function createGroup(p: { name: string; type: GroupType; currency: string; people: PersonInput[] }) {
  if (!p.name.trim()) throw new ApiError('Give the group a name');
  const g = await after(call<string>('create_group_with', { p_name: p.name.trim(), p_type: p.type, p_currency: p.currency, p_people: p.people }));
  const s = getState();
  s.members.filter((m) => m.groupId === g).forEach((m) => { if (s.profiles[m.profileId]?.status === 'invited' && s.profiles[m.profileId].email) invite(m.profileId, g); });
  return g;
}

export async function updateGroup(g: ID, patch: { name?: string; type?: GroupType; defaultCurrency?: string; simplifyDebts?: boolean }) {
  const p: Record<string, unknown> = {};
  if (patch.name !== undefined) p.name = patch.name;
  if (patch.type) p.type = patch.type;
  if (patch.defaultCurrency) p.default_currency = patch.defaultCurrency;
  if (patch.simplifyDebts !== undefined) p.simplify_debts = patch.simplifyDebts;
  await after(call('update_group', { g, p }));
}

export async function addMember(g: ID, person: PersonInput) {
  const id = await after(call<string>('add_person_to_group', { g, p_name: person.name, p_email: person.email?.trim() || null, p_phone: person.phone?.trim() || null }));
  if (person.email?.trim()) invite(id, g);
}
export const removeMember = (g: ID, pid: ID) => after(call('remove_member', { g, who: pid }));
export const deleteGroup = (g: ID, restore = false) => after(call('delete_group', { g, restore }));
export const joinGroup = (inviteToken: string) => after(call<string>('join_group', { token: inviteToken }));
export async function groupPreview(inviteToken: string): Promise<local.GroupPreview | null> {
  const rows = await call<{ id: string; name: string; type: GroupType; member_count: number }[]>('group_preview', { token: inviteToken });
  const g = rows?.[0];
  return g ? { id: g.id, name: g.name, type: g.type, memberCount: g.member_count } : null;
}
export const claimPlaceholder = (placeholder: ID) => after(call('claim_placeholder', { p_placeholder: placeholder }));

// ---------------------------------------------------------------- expenses (work offline)

const toPayload = (p: ExpenseInput) => ({
  id: p.id ?? null, client_id: p.clientId, group_id: p.groupId, description: p.description, notes: p.notes ?? null, cost: p.cost,
  currency: p.currency, category_id: p.categoryId, expense_date: p.date, split_type: p.splitType, payment_method: p.paymentMethod ?? null,
  repeat_interval: p.repeat ?? 'never', is_refund: !!p.isRefund, receipt_path: p.receiptPath ?? null,
  shares: p.shares.map((s) => ({ profile_id: s.profileId, paid: s.paid, owed: s.owed, split_input: s.input ?? null })),
  items: (p.items ?? []).map((i) => ({ kind: i.kind, name: i.name, amount: i.amount, assigned_to: i.assignedTo })),
});

const queue = (op: OutboxOp) => update((s) => ({ ...s, outbox: [...s.outbox, op] }));

export async function saveExpense(p: ExpenseInput): Promise<ID> {
  try {
    return await after(call<string>('save_expense_v2', { p: toPayload(p) }));
  } catch (e) {
    if (!isOffline(e)) throw e;
    const id = await local.saveExpense(p); // shows on this device now
    queue({ kind: 'save', input: { ...p, id: p.id } });
    return id;
  }
}

/** Many expenses into one group (a Splitwise import): 100 per call, one feed line at the end. */
export async function importExpenses(g: ID, items: ExpenseInput[], onProgress?: (done: number) => void) {
  for (let i = 0; i < items.length; i += 100) {
    const last = i + 100 >= items.length;
    await call('import_expenses', { g, items: items.slice(i, i + 100).map(toPayload), done_total: last ? items.length : null, source: 'Splitwise' });
    onProgress?.(Math.min(items.length, i + 100));
  }
  await pull();
}

export async function deleteExpense(id: ID, restore = false) {
  try { await after(call('delete_expense', { e: id, restore })); } catch (e) {
    if (!isOffline(e)) throw e;
    await local.deleteExpense(id, restore);
    queue({ kind: 'delete', id, restore });
  }
}

export async function addComment(expenseId: ID, body: string) {
  try { await after(call('add_comment', { e: expenseId, body })); } catch (e) {
    if (!isOffline(e)) throw e;
    await local.addComment(expenseId, body);
    queue({ kind: 'comment', expenseId, body });
  }
}

let flushing = false;
/** Replay offline writes in order. save_expense is idempotent on client_id, so a retry never duplicates. */
export async function flush() {
  if (flushing || !getState().outbox.length) return;
  flushing = true;
  try {
    while (getState().outbox.length) {
      const op = getState().outbox[0];
      try {
        if (op.kind === 'save') await call('save_expense_v2', { p: toPayload(op.input as ExpenseInput) });
        if (op.kind === 'delete') await call('delete_expense', { e: op.id, restore: op.restore });
        if (op.kind === 'comment') await call('add_comment', { e: op.expenseId, body: op.body });
      } catch (e) {
        if (isOffline(e)) { retryFlushSoon(); return; } // still offline: keep the queue and try again shortly
        // Refused by the server (e.g. someone deleted it meanwhile): drop it, the pull below shows the truth.
      }
      update((s) => ({ ...s, outbox: s.outbox.slice(1) }));
    }
    await pull({ full: true }); // the offline copies had device ids: replace them with the server's
  } finally { flushing = false; }
}

let retryTimer: ReturnType<typeof setTimeout> | null = null;
/** One retry 5 s after a failed upload (and again after that, until it goes through). */
function retryFlushSoon() {
  if (retryTimer) return;
  retryTimer = setTimeout(() => { retryTimer = null; flush().catch(() => {}); }, 5000);
}

export function runRecurring() { return 0; } // pg_cron does this on the server

// ---------------------------------------------------------------- start-up

let started = false;
let channel: ReturnType<SupabaseClient['channel']> | null = null;
let poll: ReturnType<typeof setInterval> | null = null;

/** Live updates need the signed-in token: a channel joined anonymously gets nothing through RLS. */
function listen(token: string) {
  sb().realtime.setAuth(token);
  if (channel) return;
  channel = sb().channel('activity')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_events' }, () => pullSoon())
    .subscribe();
  // Safety net: if the live connection drops quietly, a light refresh every 30 s while the app is open.
  poll = setInterval(() => {
    if (!getState().me) return;
    // Retry anything saved offline whose first upload attempt met a flaky connection.
    if (getState().outbox.length) flush().catch(() => {});
    if (typeof document === 'undefined' || document.visibilityState === 'visible') pullSoon(0);
  }, 30_000);
}

function stopListening() {
  if (channel) sb().removeChannel(channel);
  if (poll) clearInterval(poll);
  channel = null; poll = null;
}

/** Restore the session, keep data fresh: realtime activity, focus, and offline replay. */
export function start() {
  if (started) return;
  started = true;
  sb().auth.getSession().then(({ data }) => {
    if (!data.session) return;
    listen(data.session.access_token);
    finishSignIn().catch(() => {});
  });
  sb().auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') { stopListening(); update((s) => ({ ...s, me: null })); return; }
    if (session) listen(session.access_token); // sign-in and every token refresh
  });
  AppState.addEventListener('change', (st) => { if (st === 'active') { flush().catch(() => {}); pullSoon(0); } });
  // Web: the browser says the connection is back, so send the offline queue now.
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.addEventListener('online', () => { flush().catch(() => {}); });
}
