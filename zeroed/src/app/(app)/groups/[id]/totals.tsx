import { useMemo, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useAppState, useGroup } from '@/data/hooks';
import { totals } from '@/data/math';
import { monthTitle } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { NotFound } from '@/components/NotFound';
import { Panel, Screen } from '@/components/Screen';
import { Button, ListRow, Text } from '@/ui';
import { ScrollView } from 'react-native';
import { space } from '@/theme/tokens';

// S11. Spending over time, separate from who owes whom.
export default function Totals() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useAppState();
  const data = useGroup(id);
  const months = useMemo(() => [...new Set((data?.expenses ?? []).map((e) => e.date.slice(0, 7)))].sort().reverse(), [data]);
  const [month, setMonth] = useState<string | null>(null);
  if (!data || !data.isMember) return <NotFound what="group" />;
  const code = data.group.defaultCurrency;
  const list = data.expenses.filter((e) => !month || e.date.startsWith(month));
  const t = totals(s.me!, list, code);
  const row = (title: string, value: number, subtitle?: string) => (
    <ListRow title={title} subtitle={subtitle} trailing={<Text variant="label" numeric>{formatMoney(value, code)}</Text>} />
  );
  return (
    <Screen back title={`Totals · ${data.group.name}`}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space[2] }}>
        <Button size="sm" label="All time" variant={month === null ? 'ink' : 'secondary'} onPress={() => setMonth(null)} />
        {months.map((m) => <Button key={m} size="sm" label={monthTitle(`${m}-01`)} variant={month === m ? 'ink' : 'secondary'} onPress={() => setMonth(m)} />)}
      </ScrollView>
      <Panel>
        {row('Group spending', t.groupSpend, 'Everything the group spent')}
        {row('You paid for', t.iPaid)}
        {row('Your share', t.myShare, 'What your part of it all came to')}
        {row('Payments you made', t.paymentsMade)}
        {row('Payments you got', t.paymentsReceived)}
        <ListRow title="Change in your balance" subtitle="Paid, minus your share, plus payments made, minus payments received"
          trailing={<Text variant="label" tone={t.change > 0 ? 'owed' : t.change < 0 ? 'owe' : 'muted'} numeric>{`${t.change > 0 ? '+' : t.change < 0 ? '-' : ''}${formatMoney(t.change, code)}`}</Text>} />
      </Panel>
      <Text variant="xs" tone="muted">{`Totals count ${code} only. Expenses in other currencies are left out here, not converted.`}</Text>
    </Screen>
  );
}
