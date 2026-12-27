import { useMemo } from 'react';
import { FlatList, View } from 'react-native';
import { router } from 'expo-router';
import { showTheMath } from '@/data/math';
import type { Expense, ID, Profile } from '@/data/types';
import { dayLabel } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Pressable, Sheet, Text } from '@/ui';

/**
 * "Show the math" (fixes.md #2): every expense and payment that moves my
 * balance with one person, oldest first, with a running total that ends at
 * the balance on screen. Built from the same ledger the balance comes from.
 */
export function MathSheet({ visible, onClose, me, other, expenses, currency, profiles, simplified }: {
  visible: boolean; onClose: () => void; me: ID; other: ID; expenses: Expense[]; currency: string;
  profiles: Record<ID, Profile>; simplified?: boolean;
}) {
  const { c } = useTheme();
  const lines = useMemo(() => (visible ? showTheMath(me, other, expenses, currency) : []), [visible, me, other, expenses, currency]);
  const total = lines.at(-1)?.running ?? 0;
  const them = profiles[other]?.name.split(' ')[0] ?? 'They';
  return (
    <Sheet visible={visible} title={`You and ${them}`} onClose={onClose}>
      <Text variant="sm" tone="muted">
        {`Every expense between you two, oldest first. A plus means ${them} owes you more, a minus means you owe more.`}
      </Text>
      {/* Thousands of lines are possible: only the ones on screen are drawn. */}
      <FlatList style={{ maxHeight: 420 }} data={lines} keyExtractor={(l) => l.expense.id} initialNumToRender={14} windowSize={5}
        ListEmptyComponent={<Text tone="muted">Nothing between you two in this currency.</Text>}
        renderItem={({ item: l }) => (
          <Pressable onPress={() => { onClose(); router.push(`/expense/${l.expense.id}`); }} accessibilityRole="button"
            accessibilityLabel={`${l.expense.description}, ${l.effect > 0 ? 'plus' : 'minus'} ${formatMoney(l.effect, currency)}, running total ${formatMoney(l.running, currency)}`}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3], paddingHorizontal: space[2],
              borderRadius: radius.sm, backgroundColor: pressed ? c.surface2 : 'transparent' })}>
            <View style={{ flex: 1 }}>
              <Text variant="label" numberOfLines={1}>{l.expense.description}</Text>
              <Text variant="xs" tone="muted">{dayLabel(l.expense.date)}</Text>
            </View>
            <Text variant="label" tone={l.effect > 0 ? 'owed' : 'owe'} numeric>{`${l.effect > 0 ? '+' : '-'}${formatMoney(l.effect, currency, { symbol: false })}`}</Text>
            <Text variant="sm" tone="muted" numeric style={{ width: 96, textAlign: 'right' }}>{`${l.running < 0 ? '-' : ''}${formatMoney(l.running, currency, { symbol: false })}`}</Text>
          </Pressable>
        )} />
      <View style={{ padding: space[4], borderRadius: radius.md, backgroundColor: c.surface2, gap: 2 }}>
        <Text variant="label">{total === 0 ? 'You are even' : total > 0 ? `${them} owes you ${formatMoney(total, currency)}` : `You owe ${them} ${formatMoney(total, currency)}`}</Text>
        {simplified && <Text variant="xs" tone="muted">A group here simplifies debts: payments are rerouted through other members to cut their number, so the balance you settle can differ from this pair total. Nobody&apos;s overall total changes.</Text>}
      </View>
    </Sheet>
  );
}
