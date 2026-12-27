// Read side. Screens use these hooks only. Each derives from one immutable
// snapshot and is memoised on it. The heavy parts (expenses per group, sorted,
// and each group's balances) are worked out once per change to the expenses
// and shared by every screen, so a group of thousands costs one pass, not one
// pass per open screen per update.
import { useMemo, useSyncExternalStore } from 'react';
import { myEffect, nets, pairDebts, simplify } from './math';
import { getState, isReady, subscribe, type State } from './store';
import type { Expense, Group, ID, Profile, Transfer } from './types';
import { asc, byName, desc, newestFirst } from '@/lib/order';

export function useAppState(): State {
  return useSyncExternalStore(subscribe, getState, getState);
}
export const useReady = () => useSyncExternalStore(subscribe, isReady, isReady);

/** Signed in as a guest: no email, the login lives on this device only. */
export const useIsGuest = () => !!useAppState().guest;

export function useMe(): Profile | null {
  const s = useAppState();
  return s.me ? s.profiles[s.me] ?? null : null;
}

/** Map of currency -> amount, dropped when zero. */
export type Balances = { currency: string; amount: number }[];
const toList = (m: Map<string, number>): Balances =>
  [...m.entries()].filter(([, v]) => v !== 0).map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));

/** Expenses by group ('' = not in a group), newest first: `all` keeps deleted ones, `live` does not. */
type Index = { all: Map<string, Expense[]>; live: Map<string, Expense[]> };
const indexes = new WeakMap<State['expenses'], Index>();
const NONE: Expense[] = [];
function indexOf(s: State): Index {
  const hit = indexes.get(s.expenses);
  if (hit) return hit;
  const all = new Map<string, Expense[]>();
  for (const e of Object.values(s.expenses)) {
    const k = e.groupId ?? '';
    const list = all.get(k);
    if (list) list.push(e); else all.set(k, [e]);
  }
  const live = new Map<string, Expense[]>();
  all.forEach((list, k) => { list.sort(newestFirst); live.set(k, list.filter((e) => !e.deletedAt)); });
  const ix = { all, live };
  indexes.set(s.expenses, ix);
  return ix;
}

/** Balances for one list of live expenses, worked out once per list. */
type GroupMath = { nets: Map<string, Map<ID, number>>; simple?: Transfer[]; pairs?: Transfer[] };
const maths = new WeakMap<Expense[], GroupMath>();
function mathOf(list: Expense[]): GroupMath {
  let m = maths.get(list);
  if (!m) { m = { nets: nets(list) }; maths.set(list, m); }
  return m;
}
function transfersOf(list: Expense[], simplified: boolean): Transfer[] {
  const m = mathOf(list);
  if (simplified) return (m.simple ??= simplify(m.nets));
  return (m.pairs ??= pairDebts(list));
}

/**
 * Who pays whom, the way each group shows it: simplified groups use their
 * simplified payments, others the recorded pairs; expenses outside groups are
 * pairs. Friends and Groups use this one source, so their numbers always agree.
 */
function transfersByGroup(s: State): { groupId: string | null; transfers: Transfer[] }[] {
  const ix = indexOf(s);
  const out: { groupId: string | null; transfers: Transfer[] }[] = [];
  for (const g of Object.values(s.groups)) {
    if (g.deletedAt) continue;
    const ex = ix.live.get(g.id);
    if (ex?.length) out.push({ groupId: g.id, transfers: transfersOf(ex, g.simplifyDebts) });
  }
  out.push({ groupId: null, transfers: transfersOf(ix.live.get('') ?? NONE, false) });
  return out;
}

function withPerson(me: ID, other: ID, transfers: Transfer[]) {
  const m = new Map<string, number>();
  for (const t of transfers) {
    if (t.from === other && t.to === me) m.set(t.currency, (m.get(t.currency) ?? 0) + t.amount);
    if (t.from === me && t.to === other) m.set(t.currency, (m.get(t.currency) ?? 0) - t.amount);
  }
  return m;
}

const visibleGroup = (s: State, g: Group) => !g.deletedAt && s.members.some((m) => m.groupId === g.id && m.profileId === s.me && !m.leftAt)
  && !(s.blocked?.length && s.members.some((m) => m.groupId === g.id && !m.leftAt && s.blocked!.includes(m.profileId))); // shared with someone I blocked

export function useGroups() {
  const s = useAppState();
  return useMemo(() => {
    if (!s.me) return [];
    const ix = indexOf(s);
    return Object.values(s.groups).filter((g) => visibleGroup(s, g)).map((g) => {
      const ex = ix.live.get(g.id) ?? NONE;
      const byCur = mathOf(ex).nets;
      const mine = new Map<string, number>();
      byCur.forEach((m, cur) => mine.set(cur, m.get(s.me!) ?? 0));
      const last = ex.reduce((t, e) => (e.createdAt > t ? e.createdAt : t), g.createdAt);
      const count = s.members.filter((m) => m.groupId === g.id && !m.leftAt).length;
      return { group: g, balances: toList(mine), lastActivity: last, memberCount: count };
    }).sort((a, b) => desc(a.lastActivity, b.lastActivity));
  }, [s]);
}

export function useGroup(id: ID | undefined) {
  const s = useAppState();
  return useMemo(() => {
    const g = id ? s.groups[id] : undefined;
    if (!g || !s.me) return null;
    const members = s.members.filter((m) => m.groupId === g.id && !m.leftAt).map((m) => s.profiles[m.profileId]).filter(Boolean);
    const isMember = members.some((p) => p.id === s.me);
    const ix = indexOf(s);
    const expenses = ix.all.get(g.id) ?? NONE;
    const live = ix.live.get(g.id) ?? NONE;
    const byCur = mathOf(live).nets;
    const transfers: Transfer[] = transfersOf(live, g.simplifyDebts);
    const mine = new Map<string, number>();
    byCur.forEach((m, cur) => mine.set(cur, m.get(s.me!) ?? 0));
    return { group: g, members, isMember, expenses: live, deleted: expenses.filter((e) => e.deletedAt), nets: byCur, transfers, mine: toList(mine) };
  }, [s, id]);
}

/** Everyone I share money with: friends and group mates, with my balance across everything. */
export function usePeople() {
  const s = useAppState();
  return useMemo(() => {
    if (!s.me) return [];
    const me = s.me;
    const ids = new Set<ID>();
    s.friendships.filter((f) => !f.deletedAt && (f.a === me || f.b === me)).forEach((f) => ids.add(f.a === me ? f.b : f.a));
    const myGroups = new Set(s.members.filter((m) => m.profileId === me && !m.leftAt).map((m) => m.groupId));
    s.members.filter((m) => myGroups.has(m.groupId) && !s.groups[m.groupId]?.deletedAt).forEach((m) => ids.add(m.profileId));
    ids.delete(me);
    const debts = transfersByGroup(s).flatMap((g) => g.transfers);
    return [...ids].map((id) => {
      const m = withPerson(me, id, debts);
      return { person: s.profiles[id], balances: toList(m) };
    }).filter((x) => x.person).sort((a, b) => (Math.abs(b.balances[0]?.amount ?? 0) - Math.abs(a.balances[0]?.amount ?? 0)) || byName(a.person.name, b.person.name));
  }, [s]);
}

/** Overall: what I owe and am owed, per currency (S05). */
export function useOverall() {
  const people = usePeople();
  return useMemo(() => {
    const owe = new Map<string, number>(); const owed = new Map<string, number>();
    for (const p of people) for (const b of p.balances) {
      const m = b.amount > 0 ? owed : owe;
      m.set(b.currency, (m.get(b.currency) ?? 0) + Math.abs(b.amount));
    }
    const net = new Map<string, number>();
    owed.forEach((v, k) => net.set(k, (net.get(k) ?? 0) + v));
    owe.forEach((v, k) => net.set(k, (net.get(k) ?? 0) - v));
    return { owe: toList(owe), owed: toList(owed), net: toList(net) };
  }, [people]);
}

export function useFriend(id: ID | undefined) {
  const s = useAppState();
  return useMemo(() => {
    if (!id || !s.me || !s.profiles[id]) return null;
    const me = s.me;
    const shared = Object.values(s.expenses).filter((e) => e.shares.some((x) => x.profileId === me) && e.shares.some((x) => x.profileId === id));
    const live = shared.filter((e) => !e.deletedAt);
    const perGroup = transfersByGroup(s).map((g) => ({ group: g.groupId ? s.groups[g.groupId] : null, m: withPerson(me, id, g.transfers) }));
    const total = new Map<string, number>();
    perGroup.forEach(({ m }) => m.forEach((v, k) => total.set(k, (total.get(k) ?? 0) + v)));
    const groups = perGroup.map((g) => ({ group: g.group, balances: toList(g.m) })).filter((x) => x.balances.length);
    return {
      person: s.profiles[id],
      balances: toList(total),
      groups,
      expenses: live.sort(newestFirst),
      all: shared,
    };
  }, [s, id]);
}

export function useExpense(id: ID | undefined) {
  const s = useAppState();
  return useMemo(() => {
    const e = id ? s.expenses[id] : undefined;
    if (!e) return null;
    return {
      expense: e,
      group: e.groupId ? s.groups[e.groupId] : null,
      comments: s.comments.filter((c) => c.expenseId === e.id && !c.deletedAt).sort((a, b) => asc(a.at, b.at)),
      revisions: s.revisions.filter((r) => r.expenseId === e.id).sort((a, b) => desc(a.at, b.at)),
    };
  }, [s, id]);
}

export function useActivity() {
  const s = useAppState();
  return useMemo(() => {
    if (!s.me) return { items: [], unread: 0 };
    const blocked = new Set(s.blocked ?? []);
    const items = s.activity.filter((a) => a.audience.includes(s.me!) && !(a.actorId && blocked.has(a.actorId))).sort((a, b) => desc(a.at, b.at));
    const unread = items.filter((a) => a.at > s.activityReadAt && a.actorId !== s.me).length;
    return { items, unread };
  }, [s]);
}

export function useProfiles() {
  return useAppState().profiles;
}

export { myEffect };
