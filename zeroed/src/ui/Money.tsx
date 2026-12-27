import { View } from 'react-native';
import { currency, formatMoney } from '@/lib/money';
import { Text } from './Text';

type Size = 'inline' | 'row' | 'header' | 'hero';
const ROLE = { inline: 'base', row: 'label', header: 'xl', hero: 'money' } as const;

type Props = {
  /** Minor units. Positive = owed to you, negative = you owe, 0 = settled. */
  amount: number;
  code: string;
  size?: Size;
  /** Small line above the number, e.g. "you owe" / "owes you". Defaults by sign for rows. */
  caption?: string | false;
  align?: 'left' | 'right' | 'center';
  more?: number; // other currencies not shown
};

export function Money({ amount, code, size = 'row', caption, align = 'right', more = 0 }: Props) {
  const tone = amount > 0 ? 'owed' : amount < 0 ? 'owe' : 'muted';
  const words = amount > 0 ? 'owed to you' : amount < 0 ? 'you owe' : 'settled up';
  const label = caption === false ? undefined : caption ?? words;
  const c = currency(code);
  const spoken = amount === 0 ? 'settled up'
    : `${words} ${(Math.abs(amount) / 10 ** c.decimals).toFixed(c.decimals)} ${c.code}${more ? `, plus ${more} more currencies` : ''}`;
  return (
    <View accessible accessibilityLabel={spoken} style={{ alignItems: align === 'left' ? 'flex-start' : align === 'center' ? 'center' : 'flex-end' }}>
      {label && <Text variant="xs" tone={tone === 'muted' ? 'muted' : tone}>{label}</Text>}
      {amount === 0 && size === 'row' ? null : size === 'header' || size === 'hero' ? (
        // Big amounts: symbol and decimals step down so the whole number stays on one line on a phone.
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
          <Text variant={size === 'hero' ? 'xl' : 'lg'} tone={tone === 'muted' ? 'default' : tone}>{c.symbol}</Text>
          <Text variant={ROLE[size]} tone={tone === 'muted' ? 'default' : tone} numeric numberOfLines={1}>
            {formatMoney(amount, code, { symbol: false }).split('.')[0]}
            {c.decimals > 0 && (
              <Text variant={size === 'hero' ? 'xl' : 'lg'} tone={tone === 'muted' ? 'default' : tone} numeric>
                {`.${formatMoney(amount, code, { symbol: false }).split('.')[1]}`}
              </Text>
            )}
          </Text>
        </View>
      ) : (
        <Text variant={ROLE[size]} tone={tone} numeric>
          {formatMoney(amount, code)}
          {more > 0 && <Text variant="xs" tone="muted">{`  +${more}`}</Text>}
        </Text>
      )}
    </View>
  );
}
