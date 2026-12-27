import { View } from 'react-native';
import type { Balances } from '@/data/hooks';
import { formatMoney } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Money, Text } from '@/ui';

/** Trailing amount for a row: the biggest balance, "+n" for other currencies, "settled up" when none. */
export function RowBalance({ balances, them }: { balances: Balances; them?: boolean }) {
  if (!balances.length) return <Money amount={0} code="PKR" />;
  const top = balances[0];
  const caption = them ? (top.amount > 0 ? 'owes you' : 'you owe') : undefined;
  return <Money amount={top.amount} code={top.currency} more={balances.length - 1} caption={caption} />;
}

/** The big summary at the top of Groups and Friends (S05). */
export function OverallHero({ net, owe, owed }: { net: Balances; owe: Balances; owed: Balances }) {
  const { c } = useTheme();
  const top = net[0];
  return (
    <View style={{ backgroundColor: c.inkFill, borderRadius: radius.xl, padding: space[6], gap: space[4] }}>
      <Text variant="label" tone="onInk" style={{ opacity: 0.7 }}>
        {!top ? 'Overall' : top.amount > 0 ? 'Overall, you are owed' : 'Overall, you owe'}
      </Text>
      {top ? (() => {
        // Whole number big, symbol and decimals smaller; step the size down for long amounts so it never wraps or cuts off.
        const [whole, dec] = formatMoney(top.amount, top.currency, { symbol: false }).split('.');
        const big = whole.length <= 7 ? 'money' : whole.length <= 10 ? 'display' : 'xl';
        return (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <Text variant="xl" tone="onInk">{formatMoney(top.amount, top.currency).split(' ')[0]}</Text>
            <Text variant={big} tone="onInk" numberOfLines={1}>
              {whole}
              {dec ? <Text variant="xl" tone="onInk">{`.${dec}`}</Text> : null}
            </Text>
          </View>
        );
      })() : (
        <Text variant="display" tone="onInk">All square</Text>
      )}
      {net.length > 1 && <Text variant="sm" tone="onInk" style={{ opacity: 0.7 }}>{`plus ${net.slice(1).map((b) => `${b.amount > 0 ? '+' : '-'}${formatMoney(b.amount, b.currency)}`).join(', ')}`}</Text>}
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        <Pill label="You owe" items={owe} />
        <Pill label="Owed to you" items={owed} />
      </View>
    </View>
  );
}

function Pill({ label, items }: { label: string; items: Balances }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, gap: 2, paddingTop: space[3] }}>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1, backgroundColor: c.onInk, opacity: 0.2 }} />
      <Text variant="xs" tone="onInk" style={{ opacity: 0.7 }}>{label}</Text>
      <Text variant="label" tone="onInk" numeric numberOfLines={1}>{items[0] ? formatMoney(items[0].amount, items[0].currency) : 'Nothing'}</Text>
    </View>
  );
}
