import { useState } from 'react';
import { Home, Plane, Heart, Users, X, type LucideIcon } from 'lucide-react-native';
import { Image, Modal, View, useWindowDimensions, type ImageStyle, type StyleProp } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { Pressable } from './Pressable';
import { Text } from './Text';

// Initials sit on one of these fills, picked from the name so a person keeps
// the same colour everywhere. All pass AA with white initials.
const FILLS = ['#2B4BFF', '#6D28D9', '#0F766E', '#15803D', '#BE123C', '#B45309', '#0369A1', '#A21CAF', '#4338CA', '#C2410C', '#334155'];

/** The fill a person's avatar uses, for tinting things that belong to them (chips). */
export const colorFor = (name: string) => FILLS[[...name.replace(/\s*\(you\)$/, '')].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % FILLS.length];

const GROUP_ICON: Record<string, LucideIcon> = { home: Home, trip: Plane, couple: Heart, other: Users };

type Props = {
  name: string;
  size?: 24 | 32 | 40 | 56 | 88;
  uri?: string | null;
  invited?: boolean;
  group?: 'home' | 'trip' | 'couple' | 'other';
  /** Tapping the photo opens it large (only when there is a photo). */
  zoom?: boolean;
};

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter((w) => /^\p{L}/u.test(w)); // skip "(you)" and the like
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function Avatar({ name, size = 40, uri, invited, group, zoom }: Props) {
  const { c } = useTheme();
  const hash = [...name.replace(/\s*\(you\)$/, '')].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const ring = invited ? { borderWidth: 2, borderStyle: 'dashed' as const, borderColor: c.textFaint } : null;
  const box = { width: size, height: size, borderRadius: group ? size * 0.3 : size / 2, overflow: 'hidden' as const };

  if (group) {
    const Icon = GROUP_ICON[group];
    return (
      <View accessibilityRole="image" accessibilityLabel={`${name} group`} style={[box, { backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }]}>
        <Icon size={size * 0.45} color={c.text} strokeWidth={2.25} />
      </View>
    );
  }
  if (uri && zoom) return <ZoomPhoto name={name} uri={uri} style={[box, ring]} />;
  if (uri) return <Image source={{ uri }} accessibilityLabel={name} style={[box, ring]} />;
  return (
    <View accessibilityRole="image" accessibilityLabel={invited ? `${name}, invited` : name}
      style={[box, ring, { backgroundColor: invited ? c.surface2 : FILLS[hash % FILLS.length], alignItems: 'center', justifyContent: 'center' }]}>
      <Text weight="700" style={{ fontSize: size * 0.38, lineHeight: size * 0.46, fontFamily: fonts['700'], color: invited ? c.textMuted : '#FFFFFF' }}>
        {initials(name)}
      </Text>
    </View>
  );
}

/** A small photo that opens large on tap; tap anywhere or Back to close. */
function ZoomPhoto({ name, uri, style }: { name: string; uri: string; style: StyleProp<ImageStyle> }) {
  const [open, setOpen] = useState(false);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const side = Math.min(width - 32, height - insets.top - insets.bottom - 160, 560);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${name}, show photo large`} ring={999}>
        <Image source={{ uri }} style={style} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent navigationBarTranslucent>
        <Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="Close photo" ring={0}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
          <View style={{ position: 'absolute', top: insets.top + 12, right: 16, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <X size={26} color="#FFFFFF" />
          </View>
          <Image source={{ uri }} accessibilityLabel={`${name}'s photo`} style={{ width: side, height: side, borderRadius: 16 }} />
          <Text variant="lg" style={{ color: '#FFFFFF' }}>{name}</Text>
        </Pressable>
      </Modal>
    </>
  );
}
