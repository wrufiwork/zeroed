import { useState } from 'react';
import { Platform, Pressable as RNPressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

type Props = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle> | ((s: { pressed: boolean; focused: boolean }) => StyleProp<ViewStyle>);
  ring?: number; // corner radius of the focus ring
};

// Pressable with a keyboard focus ring on web. hitSlop pads small targets
// toward the 44pt minimum (hit.min); callers size real targets to 44.
export function Pressable({ style, ring = 12, onFocus, onBlur, hitSlop, ...rest }: Props) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <RNPressable
      {...rest}
      hitSlop={hitSlop ?? 6}
      onFocus={(e) => { setFocused(true); onFocus?.(e); }}
      onBlur={(e) => { setFocused(false); onBlur?.(e); }}
      style={({ pressed }) => [
        typeof style === 'function' ? style({ pressed, focused }) : style,
        focused && Platform.OS === 'web' && {
          outlineColor: c.focus, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2, borderRadius: ring,
        } as ViewStyle,
      ]}
    />
  );
}
