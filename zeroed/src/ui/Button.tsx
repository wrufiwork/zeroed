import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Pressable } from './Pressable';
import { Text, type Tone } from './Text';

type Variant = 'primary' | 'ink' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';
const HEIGHT: Record<Size, number> = { sm: 36, md: 44, lg: 56 };
// Button text stays a step below headings, so side-by-side buttons never crowd their edges.
const LABEL: Record<Size, { fontSize: number; lineHeight: number }> = { sm: { fontSize: 14, lineHeight: 18 }, md: { fontSize: 15, lineHeight: 20 }, lg: { fontSize: 17, lineHeight: 22 } };

type Props = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  disabled?: boolean;
  loading?: boolean;
  full?: boolean;
};

export function Button({ label, onPress, variant = 'ink', size = 'md', icon, disabled, loading, full }: Props) {
  const { c } = useTheme();
  const look: Record<Variant, { bg: string; press: string; border?: string; tone: Tone }> = {
    primary: { bg: c.accent, press: c.accentPress, tone: 'onAccent' },
    ink: { bg: c.inkFill, press: c.text, tone: 'onInk' },
    secondary: { bg: 'transparent', press: c.surface2, border: c.text, tone: 'default' },
    ghost: { bg: 'transparent', press: c.surface2, tone: 'default' },
    danger: { bg: 'transparent', press: c.oweSoft, border: c.danger, tone: 'danger' },
  };
  const l = look[variant];
  const off = disabled || loading;
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      ring={radius.pill}
      style={({ pressed }) => ({
        height: HEIGHT[size],
        paddingHorizontal: size === 'sm' ? space[4] : space[5],
        borderRadius: radius.pill,
        backgroundColor: pressed && !off ? l.press : l.bg,
        borderWidth: l.border ? 2 : 0,
        borderColor: l.border,
        alignSelf: full ? 'stretch' : undefined,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: space[2],
        opacity: disabled ? 0.4 : 1,
        transform: [{ scale: pressed && !off ? 0.98 : 1 }],
      })}
    >
      {loading ? <ActivityIndicator color={variant === 'primary' ? c.onAccent : variant === 'ink' ? c.onInk : c.text} /> : icon}
      <View style={loading ? { position: 'absolute', opacity: 0 } : { flexShrink: 1 }}>
        <Text variant="label" weight="700" tone={l.tone} style={LABEL[size]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{label}</Text>
      </View>
    </Pressable>
  );
}
