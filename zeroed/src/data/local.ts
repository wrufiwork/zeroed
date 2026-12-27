// The local (on-device) version of every write: demo mode, and the offline
// fallback for the online version. Same names, inputs and checks as the
// Postgres functions in supabase/migrations, so either can sit behind api.ts.
import { nets, validateShares } from './math';
import { day, now, token, uid } from './ids';
import { getState, reset, update, type State } from './store';
import { seed, DEMO_ID } from './seed';
import type { Activity, ActivityType, Expense, FoundPerson, FriendRequest, ReportReason, GroupType, ID, Item, PayHandles, PaymentMethod, PersonInput, Repeat, Share, SplitType } from './types';
import { normalizePhone } from '@/lib/contact';

export class ApiError extends Error {}
const fail = (msg: string): never => { throw new ApiError(msg); };
const me = () => getState().me ?? fail('Sign in first');
const isMember = (s: State, g: ID, p: ID) => s.members.some((m) => m.groupId === g && m.profileId === p && !m.leftAt);
const groupAudience = (s: State, g: ID) => s.members.filter((m) => m.groupId === g && !m.leftAt).map((m) => m.profileId);

function log(s: State, type: ActivityType, audience: ID[], extra: Partial<Activity> = {}, actor: ID | null = s.me): State {
  return { ...s, activity: [...s.activity, { id: uid(), actorId: actor, type, audience: [...new Set(audience)], payload: {}, at: now(), ...extra }] };
}

// ---------------------------------------------------------------- session

export async function signInDemo() {
  if (!getState().profiles[DEMO_ID]) await reset(seed);
  update((s) => ({ ...s, me: DEMO_ID }));
}

/** Local stand-in for sign up + claim_profile: claims an invited profile with the same email. */
export async function signUp(p: { name: string; email: string; currency: string; password?: string }): Promise<string> {
  const name = p.name.trim(); const email = p.email.trim().toLowerCase();
  if (!name) fail('Enter your name');
  if (!/^\S+@\S+\.\S+$/.test(email)) fail('Enter a valid email');
  const s = getState();
  const existing = Object.values(s.profiles).find((x) => x.email === email);
  if (existing && existing.status === 'active') fail('That email already has an account. Log in instead.');
  const id = existing?.id ?? uid();
  update((st) => ({
    ...st, me: id,
    profiles: { ...st.profiles, [id]: { ...(existing ?? {}), id, name: existing?.name ?? name, email, status: 'active', defaultCurrency: p.currency } },
  }));
  return id;
}

export async function signIn(email: string, _password?: string) {
  const e = email.trim().toLowerCase();
  const p = Object.values(getState().profiles).find((x) => x.email === e && x.status === 'active');
  if (!p) fail('No account with that email on this device yet. Sign up, or try the demo.');
  update((s) => ({ ...s, me: p!.id }));
}

export async function signOut() { update((s) => ({ ...s, me: null })); }

export async function requestPasswordReset(email: string) {
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) fail('Enter a valid email');
  // The real version sends the email through Supabase Auth.
}

export async function updateProfile(patch: { name?: string; defaultCurrency?: string; payHandles?: PayHandles }) {
  const id = me();
  if (patch.name !== undefined && !patch.name.trim()) fail('Your name cannot be empty');
  if (patch.payHandles) validateHandles(patch.payHandles);
  update((s) => ({ ...s, profiles: { ...s.profiles, [id]: { ...s.profiles[id], ...patch, name: (patch.name ?? s.profiles[id].name).trim() } } }));
}

/** Usernames only, no links or spaces, so they can be put safely into a payment link. */
export function validateHandles(h: PayHandles) {
  if (h.paypal && !/^[A-Za-z0-9]{1,20}$/.test(h.paypal)) fail('PayPal.me name: letters and numbers only');
  if (h.venmo && !/^[A-Za-z0-9_-]{5,30}$/.test(h.venmo)) fail('Venmo username: 5 to 30 letters, numbers, - or _');
  if (h.upi && !/^[A-Za-z0-9._-]{2,255}@[A-Za-z]{2,64}$/.test(h.upi)) fail('UPI ID looks like name@bank');
  if (h.other && h.other.length > 120) fail('Keep other details under 120 characters');
}

export async function setTheme(theme: State['theme']) { update((s) => ({ ...s, theme })); }
export async function markActivityRead() { update((s) => ({ ...s, activityReadAt: now() })); }

/** scrub_profile: amounts stay for everyone else, the person becomes "Deleted user". */
export async function deleteAccount() {
  const id = me();
  update((s) => ({ ...s, me: null, profiles: { ...s.profiles, [id]: { id, name: 'Deleted user', status: 'deleted', defaultCurrency: s.profiles[id].defaultCurrency } } }));
}

export async function resetDemo() { await reset(seed); }

// ---------------------------------------------------------------- people

/** Find or create a person, by email or phone. Name only is allowed (fixes.md #6); they claim it later by invite link. */
function personFor(s: State, p: PersonInput): [State, ID] {
  const email = p.email?.trim().toLowerCase() || undefined;
  if (email && !/^\S+@\S+\.\S+$/.test(email)) fail('That email does not look right');
  const phone = p.phone ? normalizePhone(p.phone) ?? fail('That phone number does not look right') : undefined;
  const found = Object.values(s.profiles).find((x) => (email && x.email === email) || (phone && x.phone === phone));
  if (found) return [s, found.id];
  if (!p.name.trim()) fail('Enter a name');
  const id = uid();
  return [{ ...s, profiles: { ...s.profiles, [id]: { id, name: p.name.trim(), email, phone, status: 'invited', defaultCurrency: s.profiles[s.me!]?.defaultCurrency ?? 'PKR', invitedBy: s.me! } } }, id];
}

export async function addFriend(p: PersonInput) {
  const m = me();
  let id = '';
  update((s0) => {
    const [s, pid] = personFor(s0, p);
    id = pid;
    if (pid === m) fail('That is you');
    const [a, b] = [m, pid].sort();
    if (s.friendships.some((f) => f.a === a && f.b === b && !f.deletedAt)) return s;
    return log({ ...s, friendships: [...s.friendships.filter((f) => !(f.a === a && f.b === b)), { a, b, createdAt: now() }] }, 'friend_added', [m, pid], { payload: { name: s.profiles[pid].name } });
  });
  return id;
}

/** Same rules as set_username on the server. Empty clears it. */
export async function setUsername(raw: string) {
  const u = raw.trim().replace(/^@/, '').toLowerCase();
  const id = me();
  if (u && !/^[a-z0-9_.]{3,20}$/.test(u)) fail('Use 3 to 20 letters, numbers, dots or underscores');
  if (u && Object.values(getState().profiles).some((p) => p.username === u && p.id !== id)) fail('That username is taken');
  update((s) => ({ ...s, profiles: { ...s.profiles, [id]: { ...s.profiles[id], username: u || undefined } } }));
}

/** Exact email or @username of someone with an account. In the demo, friends at once (no one to accept). */
export async function findPerson(handle: string): Promise<FoundPerson | null> {
  const h = handle.trim().toLowerCase();
  const s = getState();
  if (h.length < 3) return null;
  const p = Object.values(s.profiles).find((x) => x.id !== s.me && x.status === 'active'
    && (h.includes('@') && !h.startsWith('@') ? x.email?.toLowerCase() === h : x.username === h.replace(/^@/, '')));
  if (!p) return null;
  const [a, b] = [s.me!, p.id].sort();
  return { id: p.id, name: p.name, username: p.username, avatarUrl: p.avatarUrl, request: null,
    isFriend: s.friendships.some((f) => f.a === a && f.b === b && !f.deletedAt) };
}
export async function sendFriendRequest(id: ID): Promise<'sent' | 'friends'> {
  const p = getState().profiles[id];
  await addFriend({ name: p?.name ?? 'Friend', email: p?.email });
  return 'friends';
}
export async function respondFriendRequest(_id: ID, _accept: boolean) {}
export async function myFriendRequests(): Promise<FriendRequest[]> { return []; }

/** Demo: the photo stays on this device as a data address. */
export async function uploadAvatar(base64: string) {
  const id = me();
  update((s) => ({ ...s, profiles: { ...s.profiles, [id]: { ...s.profiles[id], avatarUrl: `data:image/jpeg;base64,${base64}` } } }));
}
/** Demo: the receipt stays on the device, as the picture itself. */
export async function uploadReceipt(base64: string): Promise<string> { return `data:image/jpeg;base64,${base64}`; }
export async function receiptUrl(path: string): Promise<string | null> { return path; }

export async function removeAvatar() {
  const id = me();
  update((s) => ({ ...s, profiles: { ...s.profiles, [id]: { ...s.profiles[id], avatarUrl: undefined, avatarPath: undefined } } }));
}

export async function removeFriend(other: ID) {
  const [a, b] = [me(), other].sort();
  update((s) => ({ ...s, friendships: s.friendships.map((f) => (f.a === a && f.b === b && !f.deletedAt ? { ...f, deletedAt: now() } : f)) }));
}
export async function blockUser(other: ID) {
  await removeFriend(other);
  update((s) => ({ ...s, blocked: [...new Set([...(s.blocked ?? []), other])] }));
}
export async function registerDevice(_token: string, _platform: string) {}

/** Demo: nobody to notify, so the message is only checked. */
export async function sendReminder(_to: ID, message: string) { if (!message.trim()) fail('Write a message'); }

export async function myBlocks() {
  const s = getState();
  return (s.blocked ?? []).map((id) => ({ id, name: s.profiles[id]?.name ?? 'Someone', username: s.profiles[id]?.username, avatarUrl: s.profiles[id]?.avatarUrl }));
}
export async function unblockUser(other: ID) {
  update((s) => ({ ...s, blocked: (s.blocked ?? []).filter((x) => x !== other) }));
}
/** Demo: there is no one to review it, so it is only checked. */
export async function reportUser(_other: ID, reason: ReportReason, details?: string) {
  if (!reason) fail('Choose a reason');
  if ((details ?? '').length > 1000) fail('Keep it under 1000 characters');
}

// ---------------------------------------------------------------- groups

export async function createGroup(p: { name: string; type: GroupType; currency: string; people: PersonInput[] }) {
  const m = me();
  if (!p.name.trim()) fail('Give the group a name');
  const g = uid();
  update((s0) => {
    let s = s0; const ids: ID[] = [m];
    for (const person of p.people.filter((x) => x.name.trim() || x.email?.trim() || x.phone?.trim())) {
      const [s2, pid] = personFor(s, person); s = s2; ids.push(pid);
    }
    const at = now();
    s = { ...s,
      groups: { ...s.groups, [g]: { id: g, name: p.name.trim(), type: p.type, defaultCurrency: p.currency, simplifyDebts: true, inviteToken: token(), createdBy: m, createdAt: at } },
      members: [...s.members, ...[...new Set(ids)].map((pid) => ({ groupId: g, profileId: pid, joinedAt: at }))] };
    return log(s, 'group_created', ids, { groupId: g, payload: { name: p.name.trim() } });
  });
  return g;
}

export async function updateGroup(g: ID, patch: { name?: string; type?: GroupType; defaultCurrency?: string; simplifyDebts?: boolean }) {
  const m = me();
  update((s) => {
    if (!isMember(s, g, m)) fail('You are not in this group');
    if (patch.name !== undefined && !patch.name.trim()) fail('Give the group a name');
    const next = { ...s, groups: { ...s.groups, [g]: { ...s.groups[g], ...patch } } };
    const type = patch.simplifyDebts !== undefined ? 'simplify_changed' : 'group_updated';
    return log(next, type, groupAudience(s, g), { groupId: g, payload: patch.simplifyDebts !== undefined ? { on: patch.simplifyDebts } : { name: next.groups[g].name } });
  });
}

export async function addMember(g: ID, person: PersonInput) {
  const m = me();
  update((s0) => {
    if (!isMember(s0, g, m)) fail('You are not in this group');
    const [s, pid] = personFor(s0, person);
    if (isMember(s, g, pid)) fail(`${s.profiles[pid].name} is already in this group`);
    const members = [...s.members.filter((x) => !(x.groupId === g && x.profileId === pid)), { groupId: g, profileId: pid, joinedAt: now() }];
    return log({ ...s, members }, 'member_added', [...groupAudience(s, g), pid], { groupId: g, payload: { name: s.profiles[pid].name } });
  });
}

export async function removeMember(g: ID, pid: ID) {
  const m = me();
  update((s) => {
    if (!isMember(s, g, m)) fail('You are not in this group');
    const byCur = nets(Object.values(s.expenses).filter((e) => e.groupId === g));
    if ([...byCur.values()].some((n) => (n.get(pid) ?? 0) !== 0)) fail('Settle up first: this person still has a balance in the group');
    return log({ ...s, members: s.members.map((x) => (x.groupId === g && x.profileId === pid ? { ...x, leftAt: now() } : x)) },
      'member_removed', [...groupAudience(s, g), pid], { groupId: g, payload: { name: s.profiles[pid].name } });
  });
}

export async function deleteGroup(g: ID, restore = false) {
  const m = me();
  update((s) => {
    if (!isMember(s, g, m)) fail('You are not in this group');
    return log({ ...s, groups: { ...s.groups, [g]: { ...s.groups[g], deletedAt: restore ? undefined : now() } } },
      restore ? 'group_restored' : 'group_deleted', groupAudience(s, g), { groupId: g, payload: { name: s.groups[g].name } });
  });
}

export type GroupPreview = { id: ID; name: string; type: GroupType; memberCount: number };

/** What an invite link shows before joining. */
export async function groupPreview(inviteToken: string): Promise<GroupPreview | null> {
  const s = getState();
  const g = Object.values(s.groups).find((x) => x.inviteToken === inviteToken && !x.deletedAt);
  return g ? { id: g.id, name: g.name, type: g.type, memberCount: groupAudience(s, g.id).length } : null;
}

export async function claimPlaceholder(_placeholder: ID) { fail('Claiming a spot needs the online version'); }

export async function joinGroup(inviteToken: string) {
  const m = me();
  const g = Object.values(getState().groups).find((x) => x.inviteToken === inviteToken && !x.deletedAt);
  if (!g) fail('This invite link is not valid any more');
  update((s) => {
    if (isMember(s, g!.id, m)) return s;
    const members = [...s.members.filter((x) => !(x.groupId === g!.id && x.profileId === m)), { groupId: g!.id, profileId: m, joinedAt: now() }];
    return log({ ...s, members }, 'member_added', [...groupAudience(s, g!.id), m], { groupId: g!.id, payload: { name: s.profiles[m].name } });
  });
  return g!.id;
}

// ---------------------------------------------------------------- expenses

export type ExpenseInput = {
  id?: ID; clientId: ID; groupId: ID | null; description: string; notes?: string; cost: number; currency: string;
  categoryId: number; date: string; splitType: SplitType; isRefund?: boolean; paymentMethod?: PaymentMethod;
  repeat?: Repeat; shares: Share[]; items?: Item[]; receiptPath?: string;
};

function nextDate(date: string, r: Repeat, k = 1): string | undefined {
  if (r === 'never') return undefined;
  const [y, mo, d] = date.split('-').map(Number);
  if (r === 'weekly' || r === 'fortnightly') {
    const t = new Date(y, mo - 1, d + (r === 'weekly' ? 7 : 14) * k);
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  }
  // Monthly and yearly keep month ends: 31 Jan -> 28 Feb -> 31 Mar (same as run_recurring).
  const months = r === 'monthly' ? k : 12 * k;
  const target = new Date(y, mo - 1 + months, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

/** save_expense: create or edit in one step; idempotent on clientId for offline retries. */

/** import_expenses: save each, then one "imported N" line in the feed instead of one per expense. */
export async function importExpenses(g: ID, items: ExpenseInput[], onProgress?: (done: number) => void) {
  const ids = new Set<ID>();
  for (let i = 0; i < items.length; i++) {
    ids.add(await saveExpense(items[i]));
    if (i % 25 === 24 || i === items.length - 1) onProgress?.(i + 1);
  }
  update((s) => log({ ...s, activity: s.activity.filter((a) => !(a.expenseId && ids.has(a.expenseId) && (a.type === 'expense_added' || a.type === 'payment_added'))) },
    'group_updated', groupAudience(s, g), { groupId: g, payload: { imported: items.length, source: 'Splitwise' } }));
}

export async function saveExpense(p: ExpenseInput): Promise<ID> {
  const m = me();
  const s = getState();
  const dup = !p.id && Object.values(s.expenses).find((e) => e.createdBy === m && e.clientId === p.clientId);
  if (dup) return dup.id;
  if (!p.description.trim()) fail('Add a description');
  const err = validateShares(p.cost, p.shares);
  if (err) fail(err);
  if (p.groupId) {
    if (!isMember(s, p.groupId, m)) fail('You are not in this group');
    if (p.shares.some((x) => !isMember(s, p.groupId!, x.profileId))) fail('Everyone in the expense must be in the group');
  } else if (!p.shares.some((x) => x.profileId === m)) {
    fail('You must be part of an expense outside a group');
  }
  const at = now();
  const id = p.id ?? uid();
  const old = p.id ? s.expenses[p.id] : undefined;
  if (p.id && !old) fail('This expense was deleted or does not exist');
  const repeat = p.repeat ?? old?.repeat ?? 'never';
  const e: Expense = {
    ...(old ?? {}), id, clientId: p.clientId, groupId: p.groupId, description: p.description.trim(), notes: p.notes?.trim() || undefined,
    cost: p.cost, currency: p.currency, categoryId: p.categoryId, date: p.date, splitType: p.splitType, isPayment: p.splitType === 'payment',
    isRefund: p.isRefund || undefined, paymentMethod: p.paymentMethod, repeat,
    seriesId: repeat !== 'never' ? old?.seriesId ?? uid() : undefined,
    nextRepeatOn: repeat !== 'never' ? (old?.repeat === repeat ? old.nextRepeatOn : nextDate(p.date, repeat)) : undefined,
    shares: p.shares, items: p.items, receiptPath: p.receiptPath,
    createdBy: old?.createdBy ?? m, createdAt: old?.createdAt ?? at, updatedAt: at, updatedBy: old ? m : undefined,
  };
  update((st) => {
    const audience = p.groupId ? groupAudience(st, p.groupId) : p.shares.map((x) => x.profileId);
    const next = { ...st, expenses: { ...st.expenses, [id]: e },
      revisions: old ? [...st.revisions, { id: uid(), expenseId: id, by: m, at, snapshot: old }] : st.revisions };
    return log(next, e.isPayment ? 'payment_added' : old ? 'expense_updated' : 'expense_added', audience,
      { groupId: p.groupId ?? undefined, expenseId: id, payload: { description: e.description, cost: e.cost, currency: e.currency } });
  });
  return id;
}

export async function deleteExpense(id: ID, restore = false) {
  const m = me();
  update((s) => {
    const e = s.expenses[id] ?? fail('Expense not found');
    const audience = [...(e.groupId ? groupAudience(s, e.groupId) : []), ...e.shares.map((x) => x.profileId)];
    return log({ ...s, expenses: { ...s.expenses, [id]: { ...e, deletedAt: restore ? undefined : now(), deletedBy: restore ? undefined : m } } },
      restore ? 'expense_restored' : 'expense_deleted', audience, { groupId: e.groupId ?? undefined, expenseId: id, payload: { description: e.description } });
  });
}

export async function addComment(expenseId: ID, body: string) {
  const m = me();
  const text = body.trim();
  if (!text) fail('Write something first');
  if (text.length > 2000) fail('Comments can be up to 2,000 characters');
  update((s) => {
    const e = s.expenses[expenseId] ?? fail('Expense not found');
    const audience = [...(e.groupId ? groupAudience(s, e.groupId) : []), ...e.shares.map((x) => x.profileId)];
    return log({ ...s, comments: [...s.comments, { id: uid(), expenseId, authorId: m, body: text, at: now() }] },
      'comment_added', audience, { groupId: e.groupId ?? undefined, expenseId, payload: { description: e.description, body: text.slice(0, 80) } });
  });
}

/** run_recurring: copy due bills up to today. Called on app start. */
export function runRecurring(today = day(0)) {
  const due = Object.values(getState().expenses).filter((e) => e.nextRepeatOn && e.nextRepeatOn <= today && !e.deletedAt);
  if (!due.length) return 0;
  let made = 0;
  update((s0) => {
    let s = s0;
    for (const src of due) {
      let next = src.nextRepeatOn!;
      let k = Object.values(s.expenses).filter((x) => x.seriesId === src.seriesId && x.id !== src.id).length + 1;
      while (next <= today) {
        const id = uid();
        const copy: Expense = { ...src, id, clientId: uid(), date: next, repeat: 'never', nextRepeatOn: undefined, receiptPath: undefined, createdAt: now(), updatedAt: now(), updatedBy: undefined };
        s = log({ ...s, expenses: { ...s.expenses, [id]: copy } }, 'expense_added',
          src.groupId ? groupAudience(s, src.groupId) : src.shares.map((x) => x.profileId),
          { groupId: src.groupId ?? undefined, expenseId: id, payload: { description: src.description, cost: src.cost, currency: src.currency, recurring: true } }, null);
        made += 1; k += 1;
        next = nextDate(src.date, src.repeat, k)!;
      }
      s = { ...s, expenses: { ...s.expenses, [src.id]: { ...s.expenses[src.id], nextRepeatOn: next } } };
    }
    return s;
  });
  return made;
}
