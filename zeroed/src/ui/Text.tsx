import { Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, type, type TypeRole } from '@/theme/tokens';

export type Tone = 'default' | 'muted' | 'faint' | 'accent' | 'owe' | 'owed' | 'danger' | 'success' | 'onAccent' | 'onInk';

type Props = TextProps & {
  variant?: TypeRole;
  tone?: Tone;
  weight?: keyof typeof fonts;
  align?: TextStyle['textAlign'];
  numeric?: boolean;
};

export function Text({ variant = 'base', tone = 'default', weight, align, numeric, style, ...rest }: Props) {
  const { c } = useTheme();
  const t = type[variant];
  const w = weight ?? (String(t.weight) as keyof typeof fonts);
  const color = {
    default: c.text, muted: c.textMuted, faint: c.textFaint, accent: c.accentText, owe: c.owe, owed: c.owed,
    danger: c.danger, success: c.success, onAccent: c.onAccent, onInk: c.onInk,
  }[tone];
  return (
    <RNText
      {...rest}
      style={[
        {
          fontFamily: fonts[w],
          fontSize: t.size,
          lineHeight: t.line,
          letterSpacing: 'tracking' in t ? t.tracking : 0,
          color,
          textAlign: align,
          fontVariant: numeric || variant === 'money' || variant === 'display' ? ['tabular-nums'] : undefined,
        },
        style,
      ]}
    />
  );
}
