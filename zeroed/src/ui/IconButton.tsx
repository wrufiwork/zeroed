import type { LucideIcon } from 'lucide-react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Pressable } from './Pressable';

type Props = {
  icon: LucideIcon;
  label: string; // always required: icon-only buttons are read by their label
  onPress?: () => void;
  variant?: 'plain' | 'filled' | 'fab';
  disabled?: boolean;
};

export function IconButton({ icon: Icon, label, onPress, variant = 'plain', disabled }: Props) {
  const { c } = useTheme();
  const size = variant === 'fab' ? 56 : 44;
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      ring={radius.pill}
      style={({ pressed }) => ({
        width: size, height: size, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
        backgroundColor: variant === 'fab' ? (pressed ? c.accentPress : c.accent)
          : variant === 'filled' || pressed ? c.surface2 : 'transparent',
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <Icon size={variant === 'fab' ? 28 : 22} strokeWidth={variant === 'fab' ? 2.5 : 2} color={variant === 'fab' ? c.onAccent : c.text} />
    </Pressable>
  );
}
