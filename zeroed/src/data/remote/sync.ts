// Pull: everything the signed-in person may see (RLS decides), mapped into the
// same State the screens already read. The on-device store is the cache, so the
// app opens instantly and works offline.
import type { Activity, Comment, Expense, Friendship, Group, Item, Member, Profile, Revision, Share } from '../types';
import { getState, update, updateQuietly, type State } from '../store';
import { supabase } from './client';
import { asc } from '@/lib/order';

type Row = Record<string, unknown>;
const str = (v: unknown) => (v == null ? undefined : String(v));
const num = (v: unknown) => Number(v ?? 0);

export const toExpense = (r: Row): Expense => ({
  id: String(r.id), clientId: String(r.client_id), groupId: str(r.group_id) ?? null, description: String(r.description),
  notes: str(r.notes), cost: num(r.cost), currency: String(r.currency), categoryId: num(r.category_id ?? 1), date: String(r.expense_date),
  splitType: r.split_type as Expense['splitType'], isPayment: !!r.is_payment, isRefund: !!r.is_refund || undefined,
  paymentMethod: (r.payment_method ?? undefined) as Expense['paymentMethod'], repeat: (r.repeat_interval ?? 'never') as Expense['repeat'],
  seriesId: str(r.series_id), nextRepeatOn: str(r.next_repeat_on), receiptPath: str(r.receipt_path),
  shares: ((r.expense_shares ?? r.shares ?? []) as Row[]).map((s): Share => ({
    profileId: String(s.profile_id), paid: num(s.paid), owed: num(s.owed), input: s.split_input == null ? undefined : num(s.split_input) })),
  items: ((r.expense_items ?? []) as Row[]).sort((a, b) => num(a.sort) - num(b.sort)).map((i): Item => ({
    name: String(i.name), amount: num(i.amount), kind: i.kind as Item['kind'], assignedTo: (i.assigned_to ?? []) as string[] })),
  createdBy: String(r.created_by), createdAt: String(r.created_at), updatedAt: String(r.updated_at),
  updatedBy: str(r.updated_by), deletedAt: str(r.deleted_at), deletedBy: str(r.deleted_by),
});

type Since = { col: string; from: string };

/** Every page of a query, 1000 rows at a time (PostgREST's default cap); only rows changed since `since` if given. */
async function all(table: string, select = '*', order = 'created_at', since?: Since): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    let q = supabase!.from(table).select(select);
    if (since) q = q.gte(since.col, since.from);
    const { data, error } = await q.order(order, { ascending: true }).range(from, from + 999);
    if (error) throw error;
    out.push(...((data ?? []) as unknown as Row[]));
    if (!data || data.length < 1000) return out;
  }
}

// Pulls are incremental: expenses, history and the feed come down only when
// they changed since the last pull (server timestamps, read back 5 s to catch
// late commits). Everything comes down again at start-up, every 10 minutes,
// and whenever group membership changes (joining a group brings its old
// expenses, which have old timestamps). Unchanged rows keep their objects, and
// a pull that finds nothing new does not touch the store at all, so screens
// with hundreds of expenses do not redraw every 30 seconds.
const FULL_EVERY = 10 * 60 * 1000;
const MARGIN = 5000;
const back = (iso: string) => new Date(Date.parse(iso) - MARGIN).toISOString();
const latest = (rows: Row[], col: string, prev = '') => rows.reduce((m, r) => (String(r[col] ?? '') > m ? String(r[col]) : m), prev);
/** A short fingerprint of a value, to notice when small tables changed. */
function hash(v: unknown): string {
  const text = JSON.stringify(v);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return `${text.length}:${h}`;
}
/** Same row as before? Field by field (no JSON), since a full pull checks every expense. */
function sameExpense(a: Expense, b: Expense): boolean {
  if (a.updatedAt !== b.updatedAt || a.deletedAt !== b.deletedAt || a.shares.length !== b.shares.length) return false;
  // The server does not promise an order for shares: match them by person.
  for (const x of a.shares) {
    const y = b.shares.find((z) => z.profileId === x.profileId);
    if (!y || x.paid !== y.paid || x.owed !== y.owed || x.input !== y.input) return false;
  }
  return true;
}

let chain: Promise<void> = Promise.resolve();
let launched = false; // the first pull after the app opens is always full
let started = 0;      // pulls begun, in order
let appliedUpTo = 0;  // the newest pull whose data is in the store
let session = 0;      // bumped on sign-out and account deletion
/** Sign-out or deletion: a pull that started before it must not bring the old account back when it lands. */
export function endSession() { session++; }
const STALL = 15000;
/**
 * One pull at a time; a pull asked for during another runs right after it.
 * A pull whose request never answers (a dropped connection) stops holding the
 * queue after 15 s, and if it finishes later its older data is not applied.
 */
export function pull(opts: { full?: boolean } = {}): Promise<void> {
  const run = chain.then(() => {
    const gen = ++started;
    return Promise.race([
      pullOnce(!!opts.full, gen),
      new Promise<void>((_, reject) => setTimeout(() => reject(new Error('sync took too long')), STALL)),
    ]);
  });
  chain = run.catch(() => {});
  return run;
}

async function pullOnce(forceFull: boolean, gen: number): Promise<void> {
  if (!supabase) return;
  const startedIn = session;
  const { data: me, error } = await supabase.rpc('me');
  if (error) throw error;
  if (!me) { if (startedIn === session) update((s) => ({ ...s, me: null, sync: undefined })); return; }
  const cur = getState().sync;
  const [profiles, groups, members, friendships, comments, blocks] = await Promise.all([
    all('profiles'), all('groups'), all('group_members', '*', 'joined_at'), all('friendships'), all('comments'), all('blocks'),
  ]);
  const membership = hash(members.map((m) => `${m.group_id}:${m.profile_id}:${m.left_at ?? ''}`).sort());
  const full = forceFull || !launched || !cur || cur.me !== String(me) || cur.membership !== membership || !cur.expenses
    || Date.now() - Date.parse(cur.fullAt) > FULL_EVERY;
  const [expenses, revisions, activity] = await Promise.all([
    all('expenses', '*, expense_shares(*), expense_items(*)', 'updated_at', full ? undefined : { col: 'updated_at', from: back(cur!.expenses!) }),
    all('expense_revisions', '*', 'created_at', full || !cur?.revisions ? undefined : { col: 'created_at', from: back(cur.revisions) }),
    (full || !cur?.activity
      ? supabase.from('activity_events').select('*').order('created_at', { ascending: false }).limit(500)
      : supabase.from('activity_events').select('*').gte('created_at', back(cur.activity)).order('created_at', { ascending: false }).limit(500)
    ).then((r) => { if (r.error) throw r.error; return (r.data ?? []) as Row[]; }),
  ]);
  const mine = profiles.find((p) => p.id === me);
  const small = {
    profiles: profiles.map((p): Profile => ({
      id: String(p.id), name: String(p.name), email: str(p.email), phone: str(p.phone), status: p.status as Profile['status'],
      defaultCurrency: String(p.default_currency), invitedBy: str(p.invited_by), payHandles: (p.pay_handles ?? {}) as Profile['payHandles'],
      username: str(p.username), avatarPath: str(p.avatar_path),
      avatarUrl: p.avatar_path ? supabase!.storage.from('avatars').getPublicUrl(String(p.avatar_path)).data.publicUrl : undefined })),
    groups: groups.map((g): Group => ({
      id: String(g.id), name: String(g.name), type: g.type as Group['type'], defaultCurrency: String(g.default_currency),
      simplifyDebts: !!g.simplify_debts, inviteToken: String(g.invite_token), createdBy: String(g.created_by ?? ''),
      createdAt: String(g.created_at), deletedAt: str(g.deleted_at) })),
    members: members.map((m): Member => ({ groupId: String(m.group_id), profileId: String(m.profile_id), joinedAt: String(m.joined_at), leftAt: str(m.left_at) })),
    friendships: friendships.map((f): Friendship => ({ a: String(f.user_a), b: String(f.user_b), createdAt: String(f.created_at), deletedAt: str(f.deleted_at) })),
    comments: comments.map((c): Comment => ({ id: String(c.id), expenseId: String(c.expense_id), authorId: str(c.author_id) ?? null, body: String(c.body), at: String(c.created_at), deletedAt: str(c.deleted_at) })),
    activityReadAt: str(mine?.activity_read_at),
    blocked: blocks.map((b) => String(b.blocked)).sort(),
  };
  const smallHash = hash(small);
  const prev = getState();
  // Build each expense once; keep the stored object when nothing in it changed.
  const fresh = expenses.map(toExpense);
  const changed = fresh.filter((e) => { const k = prev.expenses[e.id]; return !k || !sameExpense(k, e); });
  const seenRevisions = new Set(prev.revisions.map((x) => x.id));
  const seenActivity = new Set(prev.activity.map((x) => x.id));
  const newRevisions = revisions.filter((r) => !seenRevisions.has(String(r.id)));
  const newActivity = activity.filter((a) => !seenActivity.has(String(a.id)));
  const sync = {
    me: String(me), membership, small: smallHash,
    fullAt: full ? new Date().toISOString() : cur!.fullAt,
    expenses: latest(expenses, 'updated_at', full ? '' : cur!.expenses),
    revisions: latest(revisions, 'created_at', full ? '' : cur?.revisions),
    activity: latest(activity, 'created_at', full ? '' : cur?.activity),
  };
  if (startedIn !== session) return; // signed out or deleted while this pull was on its way
  if (gen < appliedUpTo) return; // a newer pull already brought fresher data
  appliedUpTo = gen;
  launched = true;
  // Nothing new: leave the store (and every screen) alone.
  if (!full && !changed.length && !newRevisions.length && !newActivity.length && cur?.small === smallHash) return;
  // A full pull (app start, every 10 minutes) that found nothing new: only note where it got to.
  if (full && !changed.length && Object.keys(prev.expenses).length === fresh.length && !newRevisions.length
    && revisions.length === prev.revisions.length && !newActivity.length && activity.length === prev.activity.length && cur?.small === smallHash) {
    updateQuietly((s) => ({ ...s, sync }));
    return;
  }

  const toActivity = (a: Row): Activity => ({ id: String(a.id), actorId: str(a.actor_id) ?? null, type: a.type as Activity['type'],
    groupId: str(a.group_id), expenseId: str(a.expense_id), audience: (a.audience ?? []) as string[],
    payload: (a.payload ?? {}) as Activity['payload'], at: String(a.created_at) });
  const toRevision = (r: Row): Revision => ({ id: String(r.id), expenseId: String(r.expense_id), by: String(r.revised_by ?? ''), at: String(r.created_at), snapshot: toExpense(r.snapshot as Row) });
  update((s): State => {
    let nextExpenses: Record<string, Expense>;
    if (full) {
      const same = Object.keys(s.expenses).length === fresh.length && !changed.length;
      if (same) nextExpenses = s.expenses; // nothing moved: keep the object, so every screen's cache stays valid
      else {
        nextExpenses = {};
        for (const e of fresh) { const old = s.expenses[e.id]; nextExpenses[e.id] = old && sameExpense(old, e) ? old : e; }
      }
    } else {
      nextExpenses = changed.length ? { ...s.expenses } : s.expenses;
      for (const e of changed) nextExpenses[e.id] = e;
    }
    const nextActivity = full ? activity.map(toActivity).reverse()
      : newActivity.length ? [...s.activity, ...newActivity.map(toActivity)].sort((a, b) => asc(a.at, b.at)).slice(-500) : s.activity;
    return {
      ...s,
      me: String(me),
      profiles: Object.fromEntries(small.profiles.map((p) => [p.id, p])),
      groups: Object.fromEntries(small.groups.map((g) => [g.id, g])),
      members: small.members,
      friendships: small.friendships,
      comments: small.comments,
      blocked: small.blocked,
      expenses: nextExpenses,
      revisions: full ? revisions.map(toRevision) : newRevisions.length ? [...s.revisions, ...newRevisions.map(toRevision)] : s.revisions,
      activity: nextActivity,
      activityReadAt: small.activityReadAt ?? s.activityReadAt,
      syncedAt: new Date().toISOString(),
      sync,
    };
  });
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** Coalesce bursts (realtime events, several writes) into one pull. */
export function pullSoon(ms = 400) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; pull().catch(() => {}); }, ms);
}

export const pendingWrites = () => getState().outbox.length;
