import { View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { RotateCw } from 'lucide-react-native';
import { formatMoney } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Pressable } from './Pressable';
import { Text } from './Text';

export function CategoryTile({ icon: Icon, name, selected, onPress, tint }: { icon: LucideIcon; name: string; selected?: boolean; onPress?: () => void; tint?: { fg: string; bg: string } }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: !!selected }} accessibilityLabel={name}
      ring={radius.md}
      style={({ pressed }) => ({
        width: 88, height: 88, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: space[1],
        backgroundColor: selected ? c.inkFill : pressed ? c.border : tint?.bg ?? c.surface2,
      })}>
      <Icon size={24} color={selected ? c.onInk : tint?.fg ?? c.text} />
      <Text variant="xs" tone={selected ? 'onInk' : 'default'}>{name}</Text>
    </Pressable>
  );
}

type Comment = { mine?: boolean; system?: boolean; author?: string; body: string; when: string; state?: 'sending' | 'failed' };

export function CommentBubble({ mine, system, author, body, when, state }: Comment & { onRetry?: () => void }) {
  const { c } = useTheme();
  if (system) return <Text variant="xs" tone="faint" align="center" style={{ paddingVertical: space[2] }}>{`${body} · ${when}`}</Text>;
  return (
    <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', gap: 2, opacity: state === 'sending' ? 0.6 : 1 }}>
      {!mine && author && <Text variant="xs" tone="muted">{author}</Text>}
      <View style={{ paddingHorizontal: space[4], paddingVertical: space[3], borderRadius: radius.lg,
        borderBottomRightRadius: mine ? radius.sm : radius.lg, borderBottomLeftRadius: mine ? radius.lg : radius.sm,
        backgroundColor: mine ? c.accentSoft : c.surface2 }}>
        <Text variant="sm">{body}</Text>
      </View>
      {state === 'failed'
        ? <View style={{ flexDirection: 'row', gap: space[1], alignItems: 'center', alignSelf: 'flex-end' }}>
            <RotateCw size={12} color={c.danger} /><Text variant="xs" tone="danger">Not sent. Tap to retry</Text>
          </View>
        : <Text variant="xs" tone="faint" align={mine ? 'right' : 'left'}>{state === 'sending' ? 'Sending' : when}</Text>}
    </View>
  );
}

// Spend per month. Values are written on the bars, not only implied by height.
export function Bars({ data, code, highlight }: { data: { label: string; value: number }[]; code: string; highlight?: number }) {
  const { c } = useTheme();
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View accessible accessibilityLabel={data.map((d) => `${d.label} ${formatMoney(d.value, code)}`).join(', ')}
      style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space[2], height: 180 }}>
      {data.map((d, i) => {
        const on = i === (highlight ?? data.length - 1);
        return (
          <View key={d.label} style={{ flex: 1, alignItems: 'center', gap: space[1], justifyContent: 'flex-end', height: '100%' }}>
            <Text variant="xs" tone={on ? 'accent' : 'muted'} numeric>{formatMoney(d.value, code, { symbol: false }).replace(/\.\d+$/, '')}</Text>
            <View style={{ width: '100%', height: Math.max(4, (d.value / max) * 120), borderRadius: radius.sm, backgroundColor: on ? c.accent : c.surface2 }} />
            <Text variant="xs" tone={on ? 'default' : 'muted'}>{d.label}</Text>
          </View>
        );
      })}
    </View>
  );
}
