// Reads a Splitwise group export (Group > Settings > Export as spreadsheet):
//   Date,Description,Category,Cost,Currency,<one column per person>
// Each person column is that person's net effect: positive = they paid more
// than their share (they are owed), negative = they owe. Splitwise does not
// export who paid, so shares are rebuilt from the nets: every amount and every
// balance comes out exactly the same, and who paid is worked out from who
// came out ahead on that line.
import { allocate, currency } from './money';

export type SwRow = {
  line: number; date: string; description: string; category: string;
  cost: number; currency: string; nets: number[]; isPayment: boolean;
};
export type SwFile = {
  people: string[];
  rows: SwRow[];
  /** The "Total balance" line, per currency, if the file has one. */
  totals: Record<string, number[]>;
  skipped: { line: number; reason: string }[];
};
export type SwShare = { person: number; paid: number; owed: number };

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/** "1,234.50" or "-848.67" to minor units of the currency, without floating point drift. */
export function toMinor(text: string, code: string): number | null {
  const t = text.trim().replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  const d = currency(code).decimals;
  const neg = t.startsWith('-');
  const [whole, frac = ''] = t.replace('-', '').split('.');
  const minor = Number(whole) * 10 ** d + Number((frac + '000000').slice(0, d) || 0) + (Number(frac[d] ?? 0) >= 5 ? 1 : 0);
  return neg ? -minor : minor;
}

const HEAD = ['date', 'description', 'category', 'cost', 'currency'];

export function parseSplitwise(text: string): SwFile {
  const rows = parseCsv(text);
  const head = (rows[0] ?? []).map((h) => h.trim());
  if (head.length < 7 || HEAD.some((h, i) => head[i]?.toLowerCase() !== h)) {
    throw new Error('This does not look like a Splitwise export. It should start with Date, Description, Category, Cost, Currency and then one column per person.');
  }
  const people = head.slice(5);
  const out: SwFile = { people, rows: [], totals: {}, skipped: [] };
  rows.slice(1).forEach((r, k) => {
    const line = k + 2;
    if (r.every((x) => !x.trim())) return;
    const code = (r[4] ?? '').trim().toUpperCase();
    const nets = people.map((_, i) => toMinor(r[5 + i] ?? '', code));
    if (r[1]?.trim() === 'Total balance') {
      if (nets.every((n) => n !== null)) out.totals[code] = nets as number[];
      return;
    }
    const cost = toMinor(r[3] ?? '', code);
    const date = (r[0] ?? '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return out.skipped.push({ line, reason: 'no date' }) && undefined;
    if (!/^[A-Z]{3}$/.test(code)) return out.skipped.push({ line, reason: 'no currency' }) && undefined;
    if (cost === null || cost <= 0 || nets.some((n) => n === null)) return out.skipped.push({ line, reason: 'an amount is not a number' }) && undefined;
    const n = nets as number[];
    // Splitwise rounds each person to the cent; a cent or two of drift goes to the largest line.
    const drift = n.reduce((a, b) => a + b, 0);
    if (drift !== 0) {
      if (Math.abs(drift) > people.length) return out.skipped.push({ line, reason: 'the amounts do not add up' }) && undefined;
      const big = n.reduce((bi, v, i) => (Math.abs(v) > Math.abs(n[bi]) ? i : bi), 0);
      n[big] -= drift;
    }
    if (n.every((v) => v === 0)) return out.skipped.push({ line, reason: 'nobody owes anything on it' }) && undefined;
    const category = (r[2] ?? '').trim();
    out.rows.push({ line, date, description: (r[1] ?? '').trim() || 'Expense', category, cost, currency: code, nets: n, isPayment: category === 'Payment' });
  });
  return out;
}

/**
 * Who paid and who owed, from one line's nets. People who came out ahead paid;
 * whatever the cost is beyond what they are owed was their own share, split
 * evenly between them. Everyone else owes exactly their (negative) net.
 * paid - owed always equals the net, and both columns add up to the cost.
 */
export function sharesFor(row: Pick<SwRow, 'cost' | 'nets'>): { cost: number; shares: SwShare[] } {
  const payers = row.nets.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
  const ahead = payers.reduce((t, i) => t + row.nets[i], 0);
  const cost = Math.max(row.cost, ahead);
  const own = allocate(cost - ahead, payers.map(() => 1));
  const shares: SwShare[] = [];
  row.nets.forEach((v, i) => {
    if (v > 0) { const o = own[payers.indexOf(i)]; shares.push({ person: i, paid: v + o, owed: o }); }
    else if (v < 0) shares.push({ person: i, paid: 0, owed: -v });
  });
  return { cost, shares };
}

/** Splitwise categories to zeroed's (src/data/categories.ts ids). */
export function categoryFor(name: string): number {
  const n = name.toLowerCase();
  const rules: [RegExp, number][] = [
    [/dining|food|restaurant|liquor/, 2], [/grocer/, 3], [/rent|mortgage/, 4],
    [/electric|heat|water|utilit|clean|trash|bill/, 5], [/tv|phone|internet/, 6],
    [/gas\/fuel|fuel|petrol/, 8], [/car|parking|bus|train|taxi|bicycle|transport/, 7],
    [/plane|flight/, 9], [/hotel/, 10], [/entertain|game|movie|music|sport/, 11],
    [/cloth|electronic|household|furniture|shopping/, 12], [/medical|insurance|health/, 13], [/gift/, 14],
  ];
  return rules.find(([re]) => re.test(n))?.[1] ?? 1;
}

/** Each person's balance after every line, per currency: what the import will show. */
export function balancesOf(file: Pick<SwFile, 'people' | 'rows'>): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const r of file.rows) {
    const t = (out[r.currency] ??= file.people.map(() => 0));
    r.nets.forEach((v, i) => { t[i] += v; });
  }
  return out;
}
