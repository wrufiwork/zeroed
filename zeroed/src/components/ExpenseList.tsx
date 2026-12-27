import { memo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { category, PAYMENT_ICON, tintOf } from '@/data/categories';
import { useTheme } from '@/theme/ThemeProvider';
import { myEffect } from '@/data/math';
import type { Expense, ID, Profile } from '@/data/types';
import { byMonth, parseDay } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { space } from '@/theme/tokens';
import { Button, ExpenseRow, SectionHeader } from '@/ui';
import { Panel } from './Screen';

const first = (p?: Profile) => p?.name.split(' ')[0] ?? 'Someone';

/** "You paid 4,500", "3 people paid 9,000", "Sara paid Omar 2,000". Short, so rows fit on a phone. */
export function whoLine(me: ID, e: Expense, profiles: Record<ID, Profile>): string {
  const payers = e.shares.filter((s) => s.paid > 0);
  const name = (id: ID) => (id === me ? 'You' : first(profiles[id]));
  const amt = formatMoney(e.cost, e.currency, { symbol: false });
  if (e.isPayment) {
    const to = e.shares.find((s) => s.owed > 0);
    return `${name(payers[0]?.profileId)} paid ${to ? (to.profileId === me ? 'you' : first(profiles[to.profileId])) : ''} ${amt}`;
  }
  if (e.isRefund) return `Refund of ${amt}`;
  if (payers.length === 1) return `${name(payers[0].profileId)} paid ${amt}`;
  return `${payers.length} people paid ${amt}`;
}

const Row = memo(function Row({ e, me, profiles }: { e: Expense; me: ID; profiles: Record<ID, Profile> }) {
  const { scheme } = useTheme();
  return (
    <ExpenseRow date={parseDay(e.date)} icon={e.isPayment ? PAYMENT_ICON : category(e.categoryId).icon} tint={tintOf(e.categoryId, scheme === 'dark')} description={e.description}
      who={whoLine(me, e, profiles)} yourShare={myEffect(me, e)} code={e.currency} kind={e.isPayment ? 'payment' : 'expense'}
      recurring={e.repeat !== 'never' || !!e.seriesId} receipt={!!e.receiptPath} deleted={!!e.deletedAt}
      onPress={() => router.push(`/expense/${e.id}`)} />
  );
});

const FIRST = 25;
const MORE = 60;

/**
 * Expenses grouped by month, newest first. Only the latest 25 are drawn at
 * first (an imported group can have hundreds, and every row is drawn with an
 * icon), then 60 more each time "Show older" is tapped.
 */
export function ExpenseList({ expenses, me, profiles }: { expenses: Expense[]; me: ID; profiles: Record<ID, Profile> }) {
  const [limit, setLimit] = useState(FIRST);
  const shown = expenses.length > limit ? expenses.slice(0, limit) : expenses;
  const left = expenses.length - shown.length;
  return (
    <View style={{ gap: space[4] }}>
      {byMonth(shown, (e) => e.date).map((m) => (
        <Panel key={m.title}>
          <SectionHeader title={m.title} />
          {m.items.map((e) => <Row key={e.id} e={e} me={me} profiles={profiles} />)}
        </Panel>
      ))}
      {left > 0 ? <Button label={`Show older expenses (${left} more)`} variant="secondary" full onPress={() => setLimit((n) => n + MORE)} /> : null}
    </View>
  );
}
