import { TextInput, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { formatMoney } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space, type } from '@/theme/tokens';
import { Avatar } from './Avatar';
import { Pressable } from './Pressable';
import { Text } from './Text';

export type SplitMode = 'equal' | 'exact' | 'percent' | 'shares' | 'adjustment' | 'itemized';

type Row = { id: string; name: string; input: string; amount: number; included: boolean };

type Props = {
  mode: SplitMode;
  rows: Row[];
  code: string;
  total: number;           // minor units
  onToggle?: (id: string) => void;
  onInput?: (id: string, text: string) => void;
};

const SUFFIX: Partial<Record<SplitMode, string>> = { percent: '%', shares: 'shares', adjustment: '+/-' };

// One row per person, a running total under it. Presentational: the screen
// computes amounts with allocate() so phone and server round the same way.
export function SplitEditor({ mode, rows, code, total, onToggle, onInput }: Props) {
  const { c } = useTheme();
  const assigned = rows.reduce((s, r) => s + (r.included ? r.amount : 0), 0);
  const left = total - assigned;
  return (
    <View style={{ gap: space[1] }}>
      {rows.map((r) => (
        <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 60, paddingHorizontal: space[2] }}>
          <Avatar name={r.name} size={40} />
          <View style={{ flex: 1 }}>
            <Text variant="label">{r.name}</Text>
            <Text variant="sm" tone={r.included ? 'muted' : 'faint'} numeric>{r.included ? formatMoney(r.amount, code) : 'not in this one'}</Text>
          </View>
          {mode === 'equal' ? (
            <Pressable onPress={() => onToggle?.(r.id)} accessibilityRole="checkbox" accessibilityState={{ checked: r.included }}
              accessibilityLabel={`Include ${r.name}`} ring={radius.sm}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 28, height: 28, borderRadius: radius.sm, borderWidth: 2,
                borderColor: r.included ? c.inkFill : c.borderInput, backgroundColor: r.included ? c.inkFill : 'transparent',
                alignItems: 'center', justifyContent: 'center' }}>
                {r.included && <Check size={18} color={c.onInk} strokeWidth={3} />}
              </View>
            </Pressable>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
              <TextInput value={r.input} onChangeText={(t) => onInput?.(r.id, t)} keyboardType="decimal-pad"
                accessibilityLabel={`${r.name} ${SUFFIX[mode] ?? 'amount'}`} placeholder="0" placeholderTextColor={c.textFaint}
                style={{ width: 88, height: 44, textAlign: 'right', fontFamily: fonts['700'], fontSize: type.lg.size, color: c.text,
                  borderBottomWidth: 2, borderColor: c.borderInput, fontVariant: ['tabular-nums'] }} />
              {SUFFIX[mode] && <Text variant="sm" tone="muted" style={{ width: 44 }}>{SUFFIX[mode]}</Text>}
            </View>
          )}
        </View>
      ))}
      <View accessibilityLiveRegion="polite" style={{ marginTop: space[2], padding: space[4], borderRadius: radius.md,
        backgroundColor: left === 0 ? c.surface2 : c.oweSoft, flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text variant="label" tone={left === 0 ? 'default' : 'owe'}>
          {left === 0 ? 'Adds up' : left > 0 ? `${formatMoney(left, code)} left to assign` : `${formatMoney(-left, code)} too much`}
        </Text>
        <Text variant="label" tone="muted" numeric>{`${formatMoney(assigned, code)} of ${formatMoney(total, code)}`}</Text>
      </View>
    </View>
  );
}
