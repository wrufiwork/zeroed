import type { ReactNode } from 'react';
import { ArrowRight, ChevronRight, Clock, Paperclip, Repeat, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Money } from './Money';

type ListRowProps = {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  chevron?: boolean;
  destructive?: boolean;
  onPress?: () => void;
  label?: string;
};

export function ListRow({ title, subtitle, leading, trailing, chevron, destructive, onPress, label }: ListRowProps) {
  const { c } = useTheme();
  const body = (
    <>
      {leading}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="label" tone={destructive ? 'danger' : 'default'} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text variant="sm" tone="muted" numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {trailing}
      {chevron && <ChevronRight size={20} color={c.textFaint} />}
    </>
  );
  const box = { minHeight: 64, paddingHorizontal: space[4], paddingVertical: space[3], gap: space[3],
    flexDirection: 'row' as const, alignItems: 'center' as const, borderRadius: radius.md };
  // A row without its own action is a plain container, so controls inside it
  // (a switch, a Remove button) stay usable. A disabled pressable would disable them on web.
  if (!onPress) return <View style={box}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label ?? [title, subtitle].filter(Boolean).join(', ')}
      ring={radius.md}
      style={({ pressed }) => ({ ...box, backgroundColor: pressed ? c.surface2 : 'transparent' })}
    >
      {body}
    </Pressable>
  );
}

export function SectionHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View accessibilityRole="header" style={{
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[2],
    }}>
      <Text variant="xs" tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 1.2 }}>{title}</Text>
      {right}
    </View>
  );
}

type ExpenseRowProps = {
  date: Date;
  icon: LucideIcon;
  description: string;
  who: string;          // "Ana paid Rs 3,000"
  yourShare: number;    // minor units, + you lent, - you borrowed
  code: string;
  kind?: 'expense' | 'payment';
  recurring?: boolean;
  receipt?: boolean;
  pending?: boolean;
  deleted?: boolean;
  onPress?: () => void;
  /** Category colours for the icon tile; payments use the accent. */
  tint?: { fg: string; bg: string };
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function ExpenseRow(p: ExpenseRowProps) {
  const { c } = useTheme();
  const Icon = p.kind === 'payment' ? ArrowRight : p.icon;
  return (
    <Pressable
      onPress={p.onPress}
      accessibilityRole="button"
      accessibilityLabel={`${p.description}, ${p.who}${p.pending ? ', waiting to sync' : ''}${p.deleted ? ', deleted' : ''}`}
      ring={radius.md}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 68,
        paddingHorizontal: space[4], paddingVertical: space[3], borderRadius: radius.md,
        backgroundColor: pressed ? c.surface2 : 'transparent', opacity: p.deleted ? 0.5 : 1,
      })}
    >
      <View style={{ width: 32, alignItems: 'center' }}>
        <Text variant="xs" tone="muted">{MONTHS[p.date.getMonth()]}</Text>
        <Text variant="lg" numeric>{p.date.getDate()}</Text>
      </View>
      <View style={{
        width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
        backgroundColor: p.kind === 'payment' ? c.accentSoft : p.tint?.bg ?? c.surface2,
      }}>
        <Icon size={22} color={p.kind === 'payment' ? c.accentText : p.tint?.fg ?? c.text} strokeWidth={2} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
          <Text variant="label" numberOfLines={1} style={[{ flexShrink: 1 }, p.deleted && { textDecorationLine: 'line-through' }]}>{p.description}</Text>
          {p.recurring && <Repeat size={14} color={c.textMuted} />}
          {p.receipt && <Paperclip size={14} color={c.textMuted} />}
          {p.pending && <Clock size={14} color={c.textFaint} />}
        </View>
        <Text variant="sm" tone="muted" numberOfLines={1}>{p.who}</Text>
      </View>
      {p.kind === 'payment' ? null : (
        <Money amount={p.yourShare} code={p.code} caption={p.yourShare > 0 ? 'you lent' : p.yourShare < 0 ? 'you borrowed' : 'not involved'} />
      )}
    </Pressable>
  );
}

type ActivityRowProps = {
  avatar: ReactNode;
  children: ReactNode;  // the sentence, with <Text weight="700"> for names
  when: string;
  delta?: { amount: number; code: string };
  unread?: boolean;
  action?: ReactNode;   // e.g. a Restore button
};

export function ActivityRow({ avatar, children, when, delta, unread, action }: ActivityRowProps) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3] }}>
      <View>
        {avatar}
        {unread && <View accessibilityLabel="new" style={{ position: 'absolute', right: -2, top: -2, width: 12, height: 12, borderRadius: 6, backgroundColor: c.accent, borderWidth: 2, borderColor: c.bg }} />}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="sm">{children}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          {delta && delta.amount !== 0 && <Money amount={delta.amount} code={delta.code} size="inline" caption={false} align="left" />}
          <Text variant="xs" tone="faint">{when}</Text>
        </View>
        {action}
      </View>
    </View>
  );
}

/** One choice on a form, as a card: "Paid by / You", "Split / Equally, Rs 400 each". */
export function ChoiceCard({ label, title, detail, leading, onPress, a11y, invalid }: {
  label: string; title: string; detail?: string; leading?: ReactNode; onPress: () => void; a11y: string; invalid?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} ring={radius.lg}
      style={({ pressed }) => ({
        flex: 1, minHeight: 92, padding: space[3], gap: space[2], borderRadius: radius.lg,
        backgroundColor: pressed ? c.surface2 : c.surface, borderWidth: invalid ? 2 : 1, borderColor: invalid ? c.danger : c.border,
      })}>
      <Text variant="xs" tone="muted">{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        {leading}
        <View style={{ flex: 1 }}>
          <Text variant="label" numberOfLines={1}>{title}</Text>
          {detail ? <Text variant="xs" tone={invalid ? 'danger' : 'muted'} numberOfLines={1}>{detail}</Text> : null}
        </View>
      </View>
    </Pressable>
  );
}
