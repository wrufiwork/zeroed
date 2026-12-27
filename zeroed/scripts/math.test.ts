// Same cases as replica/schema.test.mjs, against the app's own math.
//   npx tsx --tsconfig tsconfig.json scripts/math.test.ts
import { allocate, computeOwed, ledger, makeShares, nets, showTheMath, simplify, validateShares } from '../src/data/math';
import type { Expense } from '../src/data/types';
import { convert } from '../src/lib/fx';
import { payLinks } from '../src/lib/payLinks';
import { readContact } from '../src/lib/contact';
import { guessCategory } from '../src/lib/guessCategory';
import { base64ToBytes } from '../src/lib/base64';
// @ts-expect-error Node global in tsx
const Buffer = globalThis.Buffer;
import { balancesOf, categoryFor, parseCsv, parseSplitwise, sharesFor, toMinor } from '../src/lib/splitwise';
// @ts-expect-error Node types are not part of the app's tsconfig; tsx runs this in Node.
import fs from 'node:fs';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m); } };
const ex = (id: string, cost: number, payer: string, owed: Record<string, number>, currency = 'USD', date = '2026-10-11'): Expense => ({
  id, clientId: id, groupId: 'g', description: id, cost, currency, categoryId: 1, date, splitType: 'equal', isPayment: false, repeat: 'never',
  shares: makeShares(Object.keys(owed).concat(owed[payer] === undefined ? [payer] : []), { [payer]: cost }, owed),
  createdBy: payer, createdAt: date, updatedAt: date,
});

ok(allocate(10000, [1, 1, 1]).join() === '3334,3333,3333', 'allocate 100.00 three ways');
ok(allocate(100, [1, 1, 1]).reduce((a, b) => a + b) === 100, 'allocate never loses a cent');
ok(allocate(1000, [50, 30, 20]).join() === '500,300,200', 'allocate by percent');

const eq = computeOwed(10000, { type: 'equal', people: ['c', 'a', 'b'], included: { b: false }, values: {} });
ok(eq.owed.a === 5000 && eq.owed.c === 5000 && eq.owed.b === 0, 'equal split excludes b');
const pc = computeOwed(10000, { type: 'percent', people: ['a', 'b'], included: {}, values: { a: 60, b: 30 } });
ok(!!pc.error && pc.error.includes('90'), 'percent not adding to 100 is an error');
const adj = computeOwed(10000, { type: 'adjustment', people: ['a', 'b'], included: {}, values: { a: 2000, b: 0 } });
ok(adj.owed.a === 6000 && adj.owed.b === 4000, 'adjustment: a pays 20 more, rest split equally');
const it = computeOwed(1150, { type: 'itemized', people: ['a', 'b'], included: {}, values: {}, items: [
  { name: 'pizza', amount: 800, kind: 'item', assignedTo: ['a'] }, { name: 'drink', amount: 200, kind: 'item', assignedTo: ['b'] },
  { name: 'tax', amount: 200, kind: 'tax', assignedTo: [] }, { name: 'off', amount: 50, kind: 'discount', assignedTo: [] }] });
ok(!it.error && it.owed.a + it.owed.b === 1150 && it.owed.a === 920 && it.owed.b === 230, `itemized with tax and discount: ${it.owed.a}/${it.owed.b}`);

ok(validateShares(1000, [{ profileId: 'a', paid: 1000, owed: 500 }, { profileId: 'b', paid: 0, owed: 400 }]) !== undefined, 'shares that do not add up are refused');

// Same scenario as the SQL test: ana 100 split 3, bob 60 split 3, cat pays ana 10.
const e1 = ex('e1', 10000, 'ana', { ana: 3334, bob: 3333, cat: 3333 });
const e2 = ex('e2', 6000, 'bob', { ana: 2000, bob: 2000, cat: 2000 });
const e3: Expense = { ...ex('e3', 1000, 'cat', { ana: 1000, cat: 0 }), isPayment: true, splitType: 'payment' };
const n = nets([e1, e2, e3]).get('USD')!;
ok([...n.values()].reduce((a, b) => a + b, 0) === 0, 'nets sum to zero');
ok(n.get('ana') === 3666 && n.get('bob') === 667 && n.get('cat') === -4333, `nets ${n.get('ana')}, ${n.get('bob')}, ${n.get('cat')}`);
const t = simplify(nets([e1, e2, e3]));
const after = new Map(n); t.forEach((x) => { after.set(x.from, after.get(x.from)! + x.amount); after.set(x.to, after.get(x.to)! - x.amount); });
ok(t.length <= 2 && [...after.values()].every((v) => v === 0), `simplify settles exactly in ${t.length} transfers`);

const multi: Expense = { ...ex('e4', 9000, 'ana', { ana: 3000, bob: 3000, cat: 3000 }),
  shares: [{ profileId: 'ana', paid: 7000, owed: 3000 }, { profileId: 'bob', paid: 2000, owed: 3000 }, { profileId: 'cat', paid: 0, owed: 3000 }] };
const l = ledger(multi);
ok(l.reduce((a, b) => a + b.amount, 0) === 4000 && l.every((x) => x.creditor === 'ana'), 'multiple payers: 40.00 all to ana');

const refund = makeShares(['a', 'b'], { a: 1000 }, { a: 500, b: 500 }, true);
ok(refund.find((x) => x.profileId === 'a')!.owed === 1000 && refund.find((x) => x.profileId === 'b')!.paid === 500, 'refund flips who owes');

const math = showTheMath('ana', 'cat', [e1, e2, e3], 'USD');
ok(math.length === 2 && math[0].effect === 3333 && math[1].effect === -1000 && math.at(-1)!.running === 2333, `show the math: cat owes ana 23.33 (${math.map((m) => m.effect).join(', ')})`);
const sum = math.reduce((a, b) => a + b.effect, 0);
ok(sum === math.at(-1)!.running, 'running total equals the sum of lines');

// Conversion, payment links, contacts (fixes.md #3, #4, phone numbers)
const R = { base: 'USD' as const, rates: { USD: 1, PKR: 280, JPY: 150, KWD: 0.3 }, fetchedAt: '2026-10-11' };
ok(convert(2000, 'USD', 'PKR', R) === 560000, 'USD 20.00 is Rs 5,600.00 at 280');
ok(convert(560000, 'PKR', 'USD', R) === 2000, 'and back again');
ok(convert(1000, 'USD', 'JPY', R) === 1500, 'into a currency with no decimals: USD 10 is JPY 1500');
ok(convert(1000, 'USD', 'KWD', R) === 3000, 'into a currency with three decimals: USD 10 is KWD 3.000');
ok(convert(100, 'USD', 'XYZ', R) === null, 'unknown currency gives no number, not a guess');
const links = payLinks({ paypal: 'AnaPays', venmo: 'ana-k', upi: 'ana@okbank' }, 4250, 'USD', 'zeroed: Flat 4B');
ok(links.find((l) => l.app === 'PayPal')!.url === 'https://paypal.me/AnaPays/42.50USD', 'PayPal.me link carries amount and currency');
ok(links.find((l) => l.app === 'Venmo')!.url.includes('amount=42.50') && !links.find((l) => l.app === 'Venmo')!.note, 'Venmo link in USD has no warning');
ok(!links.some((l) => l.app === 'UPI'), 'UPI only for rupees (INR)');
ok(payLinks({ venmo: 'ana-k' }, 100000, 'PKR', 'x')[0].note === 'Venmo is US dollars only', 'Venmo in PKR warns');
ok(readContact('+92 300 1234567').phone === '+923001234567' && readContact('A@B.co').email === 'a@b.co', 'contact field reads phones and emails');
let threw = false; try { readContact('12'); } catch { threw = true; }
ok(threw, 'a 2 digit phone is refused');

// Splitwise import
ok(parseCsv('a,"b, c","say ""hi"""\r\n1,2,3').join('|') === 'a,b, c,say "hi"|1,2,3', 'csv: quotes, commas and doubled quotes');
ok(toMinor('-848.67', 'PKR') === -84867 && toMinor('1,234.5', 'USD') === 123450 && toMinor('10', 'JPY') === 10 && toMinor('x', 'USD') === null, 'amounts to minor units');
const sw = parseSplitwise([
  'Date,Description,Category,Cost,Currency,Ana,Bilal,Cat', '',
  '2026-01-01,Pizza,Dining out,800.00,PKR,-400.00,400.00,0.00',
  '2026-01-02,Bilal A. paid Ana A.,Payment,400.00,PKR,400.00,-400.00,0.00',
  '2026-01-03,Karhai,General,1860.00,PKR,240.00,380.00,-620.00',
  '2026-01-04,"Tea, paratha",Dining out,100.00,PKR,-33.33,66.67,-33.33',
  '2026-01-05,Broken,General,abc,PKR,1,2,3', '',
  '2026-01-06,Total balance, , ,PKR,206.67,446.66,-653.33',
].join('\n'));
ok(sw.people.join() === 'Ana,Bilal,Cat' && sw.rows.length === 4 && sw.skipped.length === 1, 'splitwise: people, rows, a bad line skipped');
ok(sw.rows[1].isPayment && categoryFor('Dining out') === 2 && categoryFor('Gas/fuel') === 8 && categoryFor('Something new') === 1, 'splitwise: payments and categories');
const sh = sw.rows.map((r) => sharesFor(r));
const keeps = sw.rows.every((r, k) => sh[k].shares.reduce((t, s) => t + s.paid, 0) === sh[k].cost && sh[k].shares.reduce((t, s) => t + s.owed, 0) === sh[k].cost
  && sh[k].shares.every((s) => s.paid - s.owed === r.nets[s.person]));
ok(keeps, 'splitwise: rebuilt shares add up to the cost and keep every net');
ok(JSON.stringify(sh[0].shares) === JSON.stringify([{ person: 0, paid: 0, owed: 40000 }, { person: 1, paid: 80000, owed: 40000 }]), 'splitwise: Bilal paid 800, split in two');
ok(sh[2].shares.filter((s) => s.paid > 0).length === 2 && sh[2].shares.find((s) => s.person === 2)!.owed === 62000, 'splitwise: two payers, Cat owes 620');
ok(balancesOf(sw).PKR.join() === sw.totals.PKR.join(), 'splitwise: a cent of rounding is absorbed and balances match the Total balance line');
const real = process.env.SW_CSV && fs.existsSync(process.env.SW_CSV) ? fs.readFileSync(process.env.SW_CSV, 'utf8') : null;
if (real) {
  const f = parseSplitwise(real);
  const all = f.rows.every((r) => { const x = sharesFor(r); return x.cost === r.cost && x.shares.every((s) => s.paid - s.owed === r.nets[s.person] && s.paid >= 0 && s.owed >= 0) && x.shares.length >= 2; });
  ok(all && balancesOf(f).PKR.join() === f.totals.PKR.join(), `real export: ${f.rows.length} lines, ${f.skipped.length} skipped, balances match Splitwise`);
}

// Category from what people type, English and Roman Urdu
const G: [string, number | null][] = [
  ['khana', 2], ['Dopahar ka khaana', 2], ['chai paratha', 2], ['Tea + milk shake', 2], ['Do piaza', 2], ['Rikshaw kiraya', 7], ['ghar ka kiraya', 4],
  ['Petrol + chai', 8], ['bijli ka bill', 5], ['PTCL bill', 6], ['sabzi aur doodh', 3], ['dawai', 13], ['Eidi', 14], ['Netflix', 11], ['kapray', 12],
  ['Hotel in Murree', 10], ['Daewoo ticket', 9], ['Careem to office', 7], ['xyz', null], ['', null],
];
ok(G.every(([t, id]) => guessCategory(t) === id), `guessCategory: ${G.filter(([t, id]) => guessCategory(t) !== id).map(([t]) => t).join(', ') || 'all 20 cases right'}`);

// Photo upload: base64 back to the exact bytes, every length and byte value
{
  let good = true;
  for (let n = 0; n < 300 && good; n++) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n) % 256);
    const b64 = Buffer.from(bytes).toString('base64');
    const back = base64ToBytes(`data:image/jpeg;base64,${b64}`);
    good = back.length === n && back.every((v, i) => v === bytes[i]);
  }
  ok(good, 'base64 decodes to the same bytes (0 to 299 bytes, with a data: prefix)');
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
