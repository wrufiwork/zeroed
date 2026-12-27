// Demo data so every screen has something real to show. Names and amounts
// are made up. "Try the demo" signs in as Ayesha.
import { computeOwed, makeShares } from './math';
import { day, now, token } from './ids';
import { empty, type State } from './store';
import type { Expense, GroupType, ID, Repeat } from './types';
import { asc } from '@/lib/order';

export const DEMO_ID = 'p-ayesha';

const P = {
  ayesha: DEMO_ID, bilal: 'p-bilal', sara: 'p-sara', omar: 'p-omar', hina: 'p-hina', zain: 'p-zain', maryam: 'p-maryam',
};

let n = 0;
function exp(
  groupId: ID | null, description: string, rupees: number, payer: ID, people: ID[], categoryId: number, daysAgo: number,
  opts: { currency?: string; repeat?: Repeat; payment?: boolean; by?: ID } = {},
): Expense {
  const currency = opts.currency ?? 'PKR';
  const cost = Math.round(rupees * 100);
  const owed = opts.payment
    ? { [people.find((p) => p !== payer)!]: cost }
    : computeOwed(cost, { type: 'equal', people, included: {}, values: {} }).owed;
  const at = new Date(Date.now() - daysAgo * 86400000).toISOString();
  n += 1;
  return {
    id: `e-${n}`, clientId: `c-${n}`, groupId, description, cost, currency, categoryId, date: day(-daysAgo),
    splitType: opts.payment ? 'payment' : 'equal', isPayment: !!opts.payment, paymentMethod: opts.payment ? 'cash' : undefined,
    repeat: opts.repeat ?? 'never', seriesId: opts.repeat && opts.repeat !== 'never' ? `s-${n}` : undefined,
    nextRepeatOn: opts.repeat === 'monthly' ? day(30 - daysAgo) : undefined,
    shares: makeShares(people, { [payer]: cost }, owed), createdBy: opts.by ?? payer, createdAt: at, updatedAt: at,
  };
}

export function seed(): State {
  const s = empty();
  const t = now();
  const person = (id: ID, name: string, email: string, status: 'active' | 'invited' = 'active') =>
    (s.profiles[id] = { id, name, email, status, defaultCurrency: 'PKR' });
  person(P.ayesha, 'Ayesha Khan', 'ayesha@example.com');
  person(P.bilal, 'Bilal Raza', 'bilal@example.com');
  person(P.sara, 'Sara Ahmed', 'sara@example.com');
  person(P.omar, 'Omar Farooq', 'omar@example.com');
  person(P.hina, 'Hina Malik', 'hina@example.com', 'invited');
  person(P.zain, 'Zain Ali', 'zain@example.com');
  person(P.maryam, 'Maryam Iqbal', 'maryam@example.com');

  const group = (id: ID, name: string, type: GroupType, members: ID[], daysAgo: number, simplify = true) => {
    s.groups[id] = { id, name, type, defaultCurrency: 'PKR', simplifyDebts: simplify, inviteToken: token(), createdBy: P.ayesha,
      createdAt: new Date(Date.now() - daysAgo * 86400000).toISOString() };
    members.forEach((p) => s.members.push({ groupId: id, profileId: p, joinedAt: s.groups[id].createdAt }));
  };
  group('g-flat', 'Flat 4B', 'home', [P.ayesha, P.bilal, P.sara], 120);
  group('g-hunza', 'Hunza trip', 'trip', [P.ayesha, P.bilal, P.omar, P.zain, P.hina], 40);
  group('g-dinner', 'Thursday dinners', 'other', [P.ayesha, P.maryam, P.sara], 200);

  const flat = [P.ayesha, P.bilal, P.sara];
  const hunza = [P.ayesha, P.bilal, P.omar, P.zain, P.hina];
  const list: Expense[] = [
    exp('g-flat', 'Rent, October', 90000, P.ayesha, flat, 4, 10, { repeat: 'monthly' }),
    exp('g-flat', 'Electricity bill', 9800, P.bilal, flat, 5, 8),
    exp('g-flat', 'Groceries', 4500, P.sara, flat, 3, 5),
    exp('g-flat', 'Internet', 3600, P.ayesha, flat, 6, 3, { repeat: 'monthly' }),
    exp('g-flat', 'Gas cylinder', 2400, P.bilal, flat, 5, 1),
    exp('g-hunza', 'Hotel, 3 nights', 54000, P.omar, hunza, 10, 30),
    exp('g-hunza', 'Jeep to Attabad', 12000, P.ayesha, hunza, 7, 29),
    exp('g-hunza', 'Dinner at Karimabad', 7500, P.zain, hunza, 2, 29),
    exp('g-hunza', 'Fuel', 15000, P.bilal, hunza, 8, 28),
    exp('g-hunza', 'Apricot cake for everyone', 1750, P.hina, hunza, 2, 27, { by: P.ayesha }),
    exp('g-hunza', 'Bilal paid Ayesha back', 5000, P.bilal, [P.bilal, P.ayesha], 1, 20, { payment: true }),
    exp('g-dinner', 'Biryani night', 6000, P.maryam, [P.ayesha, P.maryam, P.sara], 2, 90),
    exp('g-dinner', 'Settled up', 2000, P.ayesha, [P.ayesha, P.maryam], 1, 85, { payment: true }),
    exp('g-dinner', 'Sara settled up', 2000, P.sara, [P.sara, P.maryam], 1, 85, { payment: true }),
    exp(null, 'Cinema tickets', 2400, P.omar, [P.ayesha, P.omar], 11, 6),
  ];
  list.forEach((e) => (s.expenses[e.id] = e));

  [[P.ayesha, P.omar], [P.ayesha, P.maryam]].forEach(([x, y]) => {
    const [a, b] = [x, y].sort();
    s.friendships.push({ a, b, createdAt: t });
  });

  let k = 0;
  for (const e of list.slice().sort((a, b) => asc(a.createdAt, b.createdAt))) {
    const audience = e.groupId ? s.members.filter((m) => m.groupId === e.groupId).map((m) => m.profileId) : e.shares.map((x) => x.profileId);
    s.activity.push({ id: `a-${++k}`, actorId: e.createdBy, type: e.isPayment ? 'payment_added' : 'expense_added', groupId: e.groupId ?? undefined,
      expenseId: e.id, audience, payload: { description: e.description, cost: e.cost, currency: e.currency }, at: e.createdAt });
  }
  s.comments.push({ id: 'c-1', expenseId: 'e-2', authorId: P.sara, body: 'Was this the September bill or October?', at: new Date(Date.now() - 7 * 86400000).toISOString() });
  s.comments.push({ id: 'c-2', expenseId: 'e-2', authorId: P.bilal, body: 'October. Photo of the bill is in the group chat.', at: new Date(Date.now() - 7 * 86400000 + 3600000).toISOString() });
  s.activityReadAt = new Date(Date.now() - 4 * 86400000).toISOString();
  return s;
}
