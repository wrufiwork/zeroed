import { useState, type ReactNode } from 'react';
import { View, useWindowDimensions, type ScrollViewProps } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import { ArrowLeft, House, X } from 'lucide-react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { layout, radius, space } from '@/theme/tokens';
import { IconButton, Text } from '@/ui';

type HeaderProps = {
  title?: string;
  back?: boolean | 'close';
  onBack?: () => void;
  right?: ReactNode;
  big?: boolean; // large title under the bar, for tab roots
};

export function Header({ title, back, onBack, right, big }: HeaderProps) {
  const goBack = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/home')));
  const path = usePathname();
  const { width } = useWindowDimensions();
  // Main tabs on phones: a small Home button at the top left (Home has no tab of its own;
  // wide screens use the zeroed logo in the sidebar).
  const showHome = big && !back && path !== '/home' && width < layout.breakpoints.md;
  return (
    <View style={{ gap: space[1] }}>
      <View style={{ height: layout.header, flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
        {back ? <IconButton icon={back === 'close' ? X : ArrowLeft} label={back === 'close' ? 'Close' : 'Back'} onPress={goBack} /> : null}
        {showHome ? <IconButton icon={House} label="Home" onPress={() => router.navigate('/home')} /> : null}
        {!big && title ? <Text variant="lg" numberOfLines={1} style={{ flex: 1, marginLeft: back ? 0 : space[1] }} accessibilityRole="header">{title}</Text> : <View style={{ flex: 1 }} />}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>{right}</View>
      </View>
      {big && title ? <Text variant="display" accessibilityRole="header" numberOfLines={2}>{title}</Text> : null}
    </View>
  );
}

type ScreenProps = HeaderProps & {
  children: ReactNode;
  scroll?: boolean;
  footer?: ReactNode;        // pinned at the bottom (save buttons)
  wide?: boolean;            // allow the wide layout width
  refreshControl?: ScrollViewProps['refreshControl'];
  bottomInset?: number;      // space for the tab bar
};

export function Screen({ children, scroll = true, footer, wide, bottomInset = 0, refreshControl, ...header }: ScreenProps) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const max = wide ? layout['wide-max'] : layout['content-max'];
  const pad = width >= layout.breakpoints.md ? space[6] : space[4];
  const [footerH, setFooterH] = useState(0);
  const inner = (
    <View style={{ width: '100%', maxWidth: max, alignSelf: 'center', paddingHorizontal: pad, gap: space[4] }}>
      <Header {...header} />
      {children}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      {/* The field being typed in always scrolls into view above the keyboard (and above the pinned footer). */}
      {scroll ? (
        <KeyboardAwareScrollView keyboardShouldPersistTaps="handled" refreshControl={refreshControl} bottomOffset={footerH + space[4]}
          contentContainerStyle={{ paddingBottom: space[10] + bottomInset + (footer ? 0 : insets.bottom) }}>
          {inner}
        </KeyboardAwareScrollView>
      ) : <View style={{ flex: 1 }}>{inner}</View>}
      {footer ? (
        // Rides up with the keyboard; the safe-area padding is not needed while the keyboard is open.
        <KeyboardStickyView offset={{ closed: 0, opened: Math.max(insets.bottom, space[3]) - space[3] + bottomInset }}>
          <View onLayout={(e) => setFooterH(e.nativeEvent.layout.height)}
            style={{ borderTopWidth: 1, borderColor: c.border, backgroundColor: c.bg, paddingBottom: Math.max(insets.bottom, space[3]) + bottomInset }}>
            <View style={{ width: '100%', maxWidth: max, alignSelf: 'center', paddingHorizontal: pad, paddingTop: space[3] }}>{footer}</View>
          </View>
        </KeyboardStickyView>
      ) : null}
    </View>
  );
}

/** Rounded white block that groups rows. */
export function Panel({ children, padded }: { children: ReactNode; padded?: boolean }) {
  const { c } = useTheme();
  return <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, paddingVertical: space[2], paddingHorizontal: padded ? space[4] : 0, overflow: 'hidden' }}>{children}</View>;
}

/** Grey block that pulses while data loads (skeleton). */
export function Skeleton({ h = 64, w = '100%' as number | `${number}%` }) {
  const { c } = useTheme();
  return <View accessibilityLabel="Loading" style={{ height: h, width: w, borderRadius: radius.md, backgroundColor: c.surface2 }} />;
}
