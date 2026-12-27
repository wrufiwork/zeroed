// The money rules, shared by every screen. Pure functions, integer minor
// units only. allocate, ledger and simplify mirror replica/schema.sql
// (allocate, rebuild_ledger, simplified_debts) step for step, so the phone
// and the server always produce the same numbers.
import { allocate } from '@/lib/money';
import type { Expense, ID, Item, Share, SplitType, Transfer } from './types';
import { oldestFirst } from '@/lib/order';

export { allocate };

const byId = (a: ID, b: ID) => (a < b ? -1 : a > b ? 1 : 0);

export type SplitInput = {
  type: Exclude<SplitType, 'payment'>;
  people: ID[];                      // everyone in the expense
  included: Record<ID, boolean>;     // equal: who is in
  values: Record<ID, number>;        // exact: minor units; percent/shares: number; adjustment: minor units
  items?: Item[];
};

export type SplitResult = { owed: Record<ID, number>; error?: string; left: number };

/** How much each person owes for an expense of `total` minor units. */
export function computeOwed(total: number, s: SplitInput): SplitResult {
  const ids = [...s.people].sort(byId);
  const owed: Record<ID, number> = Object.fromEntries(ids.map((id) => [id, 0]));
  const fill = (weights: number[]) => allocate(total, weights).forEach((v, i) => (owed[ids[i]] = v));
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

  switch (s.type) {
    case 'equal': {
      const w = ids.map((id) => (s.included[id] === false ? 0 : 1));
      if (sum(w) === 0) return { owed, left: total, error: 'Pick at least one person' };
      fill(w);
      return { owed, left: 0 };
    }
    case 'exact': {
      ids.forEach((id) => (owed[id] = Math.max(0, Math.round(s.values[id] ?? 0))));
      const left = total - sum(Object.values(owed));
      return { owed, left, error: left !== 0 ? 'Amounts must add up to the total' : undefined };
    }
    case 'percent': {
      const p = ids.map((id) => Math.max(0, s.values[id] ?? 0));
      const pct = Math.round(sum(p) * 100) / 100;
      if (pct !== 100) {
        ids.forEach((id, i) => (owed[id] = Math.round((total * p[i]) / 100)));
        return { owed, left: total - sum(Object.values(owed)), error: `Percentages add up to ${pct}%, not 100%` };
      }
      fill(p);
      return { owed, left: 0 };
    }
    case 'shares': {
      const w = ids.map((id) => Math.max(0, s.values[id] ?? 0));
      if (sum(w) === 0) return { owed, left: total, error: 'Give someone at least one share' };
      fill(w);
      return { owed, left: 0 };
    }
    case 'adjustment': {
      // Each person's adjustment is added to an equal split of what is left.
      const adj = ids.map((id) => Math.round(s.values[id] ?? 0));
      const rest = total - sum(adj);
      if (rest < 0) return { owed, left: rest, error: 'Adjustments are bigger than the total' };
      allocate(rest, ids.map(() => 1)).forEach((v, i) => (owed[ids[i]] = v + adj[i]));
      if (ids.some((id) => owed[id] < 0)) return { owed, left: 0, error: 'Someone would owe less than zero' };
      return { owed, left: 0 };
    }
    case 'itemized': {
      const items = s.items ?? [];
      const base: Record<ID, number> = Object.fromEntries(ids.map((id) => [id, 0]));
      for (const it of items.filter((i) => i.kind === 'item')) {
        const who = it.assignedTo.length ? [...it.assignedTo].sort(byId) : ids;
        allocate(it.amount, who.map(() => 1)).forEach((v, i) => (base[who[i]] += v));
      }
      const subtotal = sum(Object.values(base));
      const extra = sum(items.filter((i) => i.kind === 'tax' || i.kind === 'tip').map((i) => i.amount))
        - sum(items.filter((i) => i.kind === 'discount').map((i) => i.amount));
      // Tax, tip and discounts spread in proportion to what each person had.
      const spread = subtotal > 0 ? allocateSigned(extra, ids.map((id) => base[id])) : ids.map(() => 0);
      ids.forEach((id, i) => (owed[id] = base[id] + spread[i]));
      const left = total - sum(Object.values(owed));
      return { owed, left, error: left !== 0 ? 'Items, tax and tip must add up to the total' : undefined };
    }
  }
}

function allocateSigned(total: number, weights: number[]) {
  if (weights.every((w) => w === 0)) return weights.map(() => 0);
  const parts = allocate(Math.abs(total), weights);
  return total < 0 ? parts.map((p) => -p) : parts;
}

/** Turn who-paid and who-owes into shares. A refund flips the direction. */
export function makeShares(people: ID[], paid: Record<ID, number>, owed: Record<ID, number>, refund = false): Share[] {
  return [...people].sort(byId).map((id) => (refund
    ? { profileId: id, paid: owed[id] ?? 0, owed: paid[id] ?? 0 }
    : { profileId: id, paid: paid[id] ?? 0, owed: owed[id] ?? 0 }));
}

export function validateShares(cost: number, shares: Share[]): string | undefined {
  if (!Number.isInteger(cost) || cost <= 0) return 'Enter an amount above zero';
  if (shares.length < 2) return 'An expense needs at least two people';
  const p = shares.reduce((s, x) => s + x.paid, 0);
  const o = shares.reduce((s, x) => s + x.owed, 0);
  if (p !== cost) return 'What people paid must add up to the total';
  if (o !== cost) return 'The split must add up to the total';
  return undefined;
}

export type LedgerEntry = { expenseId: ID; debtor: ID; creditor: ID; currency: string; amount: number };

/** Who owes whom for one expense: each debt spread over the people owed, by how much they are owed. */
export function ledger(e: Expense): LedgerEntry[] {
  const shares = [...e.shares].sort((a, b) => byId(a.profileId, b.profileId));
  const creditors = shares.filter((s) => s.paid > s.owed);
  if (!creditors.length) return [];
  const weights = creditors.map((c) => c.paid - c.owed);
  const out: LedgerEntry[] = [];
  for (const d of shares.filter((s) => s.owed > s.paid)) {
    allocate(d.owed - d.paid, weights).forEach((amount, i) => {
      if (amount > 0) out.push({ expenseId: e.id, debtor: d.profileId, creditor: creditors[i].profileId, currency: e.currency, amount });
    });
  }
  return out;
}

/** Net per person per currency. Positive = is owed money. */
export function nets(expenses: Expense[]): Map<string, Map<ID, number>> {
  const out = new Map<string, Map<ID, number>>();
  for (const e of expenses) {
    if (e.deletedAt) continue;
    const m = out.get(e.currency) ?? new Map<ID, number>();
    for (const s of e.shares) m.set(s.profileId, (m.get(s.profileId) ?? 0) + s.paid - s.owed);
    out.set(e.currency, m);
  }
  return out;
}

/** Fewest transfers, greedy: largest debtor pays largest creditor. Same tie-breaks as SQL. */
export function simplify(byCurrency: Map<string, Map<ID, number>>): Transfer[] {
  const out: Transfer[] = [];
  for (const cur of [...byCurrency.keys()].sort()) {
    const entries = [...byCurrency.get(cur)!.entries()].filter(([, v]) => v !== 0).sort((a, b) => byId(a[0], b[0]));
    const ids = entries.map((e) => e[0]);
    const n = entries.map((e) => e[1]);
    for (;;) {
      let di = -1, ci = -1;
      for (let i = 0; i < n.length; i++) {
        if (n[i] < 0 && (di < 0 || n[i] < n[di])) di = i;
        if (n[i] > 0 && (ci < 0 || n[i] > n[ci])) ci = i;
      }
      if (di < 0 || ci < 0) break;
      const pay = Math.min(-n[di], n[ci]);
      out.push({ from: ids[di], to: ids[ci], currency: cur, amount: pay });
      n[di] += pay;
      n[ci] -= pay;
    }
  }
  return out;
}

/** Debts as recorded, netted per pair, without simplification. */
export function pairDebts(expenses: Expense[]): Transfer[] {
  const m = new Map<string, number>();
  for (const e of expenses) {
    if (e.deletedAt) continue;
    for (const l of ledger(e)) {
      const [a, b] = [l.debtor, l.creditor].sort(byId);
      const key = `${a}|${b}|${l.currency}`;
      m.set(key, (m.get(key) ?? 0) + (l.debtor === a ? l.amount : -l.amount));
    }
  }
  const out: Transfer[] = [];
  for (const [key, v] of m) {
    if (v === 0) continue;
    const [a, b, currency] = key.split('|');
    out.push(v > 0 ? { from: a, to: b, currency, amount: v } : { from: b, to: a, currency, amount: -v });
  }
  return out;
}

/** My balance with one person, per currency. Positive = they owe me. */
export function balanceWith(me: ID, other: ID, expenses: Expense[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const t of pairDebts(expenses)) {
    if (t.from === other && t.to === me) out.set(t.currency, (out.get(t.currency) ?? 0) + t.amount);
    if (t.from === me && t.to === other) out.set(t.currency, (out.get(t.currency) ?? 0) - t.amount);
  }
  return out;
}

export type MathLine = { expense: Expense; effect: number }; // + they owe me more, - I owe them more

/** "Show the math": every expense that moves my balance with one person, oldest first, with a running total. */
export function showTheMath(me: ID, other: ID, expenses: Expense[], currency: string) {
  const lines: (MathLine & { running: number })[] = [];
  let running = 0;
  const sorted = expenses.filter((e) => !e.deletedAt && e.currency === currency)
    .sort(oldestFirst);
  for (const e of sorted) {
    let effect = 0;
    for (const l of ledger(e)) {
      if (l.debtor === other && l.creditor === me) effect += l.amount;
      if (l.debtor === me && l.creditor === other) effect -= l.amount;
    }
    if (effect !== 0) {
      running += effect;
      lines.push({ expense: e, effect, running });
    }
  }
  return lines;
}

/** My share of an expense, for list rows: + I lent, - I borrowed, 0 not involved. */
export function myEffect(me: ID, e: Expense): number {
  const s = e.shares.find((x) => x.profileId === me);
  return s ? s.paid - s.owed : 0;
}

/** Group totals for a period (S11). */
export function totals(me: ID, expenses: Expense[], currency: string) {
  let groupSpend = 0, iPaid = 0, myShare = 0, paymentsMade = 0, paymentsReceived = 0;
  for (const e of expenses) {
    if (e.deletedAt || e.currency !== currency) continue;
    const s = e.shares.find((x) => x.profileId === me);
    if (e.isPayment) {
      if (s) { paymentsMade += s.paid; paymentsReceived += s.owed; }
      continue;
    }
    groupSpend += e.isRefund ? -e.cost : e.cost;
    if (s) { iPaid += e.isRefund ? -s.owed : s.paid; myShare += e.isRefund ? -s.paid : s.owed; }
  }
  return { groupSpend, iPaid, myShare, paymentsMade, paymentsReceived, change: iPaid - myShare + paymentsMade - paymentsReceived };
}
