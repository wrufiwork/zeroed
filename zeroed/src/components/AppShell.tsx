import type { ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Activity, CircleUser, Plus, Users, UsersRound, type LucideIcon } from 'lucide-react-native';
import { useActivity, useGroups, useMe } from '@/data/hooks';
import { useTheme } from '@/theme/ThemeProvider';
import { layout, radius, space } from '@/theme/tokens';
import { Avatar, Button, Mark, Pressable, Text } from '@/ui';

type Tab = { href: string; label: string; icon: LucideIcon };
const TABS: Tab[] = [
  { href: '/groups', label: 'Groups', icon: Users },
  { href: '/friends', label: 'Friends', icon: UsersRound },
  { href: '/activity', label: 'Activity', icon: Activity },
  { href: '/account', label: 'Account', icon: CircleUser },
];

export const TAB_BAR_HEIGHT = layout.tabbar;

/** Screens where the phone tab bar should show (tab roots only). */
const TAB_ROOTS = new Set(['/home', ...TABS.map((t) => t.href)]);

export function useWide() {
  return useWindowDimensions().width >= layout.breakpoints.md;
}

/** Bottom padding a tab-root screen needs so the last row clears the tab bar on phones. */
export function useTabInset() {
  const wide = useWide();
  const path = usePathname();
  return !wide && TAB_ROOTS.has(path) ? TAB_BAR_HEIGHT + space[6] : 0;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const wide = useWide();
  const path = usePathname();
  if (wide) {
    return (
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
        <Sidebar path={path} />
        <View style={{ flex: 1 }}>{children}</View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {children}
      {TAB_ROOTS.has(path) && <TabBar path={path} />}
    </View>
  );
}

function TabBar({ path }: { path: string }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { unread } = useActivity();
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: Math.max(insets.bottom, space[2]),
      backgroundColor: c.bg, borderTopWidth: 1, borderColor: c.border }}>
      <View role="navigation" aria-label="Main" style={{ height: TAB_BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[2] }}>
        {TABS.slice(0, 2).map((t) => <TabButton key={t.href} tab={t} active={path === t.href} />)}
        <View style={{ width: 72, alignItems: 'center' }}>
          <Pressable onPress={() => router.push('/expense/new')} accessibilityRole="button" accessibilityLabel="Add an expense"
            ring={radius.pill}
            style={({ pressed }) => ({ width: 56, height: 56, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
              backgroundColor: pressed ? c.accentPress : c.accent, marginTop: -space[6], borderWidth: 4, borderColor: c.bg })}>
            <Plus size={28} color={c.onAccent} strokeWidth={2.5} />
          </Pressable>
        </View>
        {TABS.slice(2).map((t) => <TabButton key={t.href} tab={t} active={path === t.href} badge={t.href === '/activity' ? unread : 0} />)}
      </View>
    </View>
  );
}

function TabButton({ tab, active, badge = 0 }: { tab: Tab; active: boolean; badge?: number }) {
  const { c } = useTheme();
  const Icon = tab.icon;
  return (
    <Pressable onPress={() => router.navigate(tab.href as never)} accessibilityRole="link" aria-current={active ? 'page' : undefined}
      accessibilityLabel={badge ? `${tab.label}, ${badge} new` : tab.label} ring={radius.md}
      style={{ flex: 1, height: TAB_BAR_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
      <View>
        <Icon size={24} color={active ? c.text : c.textFaint} strokeWidth={active ? 2.5 : 2} />
        {badge > 0 && <View style={{ position: 'absolute', top: -2, right: -4, width: 10, height: 10, borderRadius: 5, backgroundColor: c.accent, borderWidth: 2, borderColor: c.bg }} />}
      </View>
      <Text variant="xs" tone={active ? 'default' : 'faint'} weight={active ? '700' : '500'}>{tab.label}</Text>
    </Pressable>
  );
}

function Sidebar({ path }: { path: string }) {
  const { c } = useTheme();
  const me = useMe();
  const groups = useGroups();
  const { unread } = useActivity();
  return (
    <View style={{ width: layout.sidebar, borderRightWidth: 1, borderColor: c.border, padding: space[5], gap: space[5] }}>
      <Pressable onPress={() => router.navigate('/home' as never)} accessibilityRole="link" accessibilityLabel="zeroed, home" ring={radius.md}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], height: layout.header }}>
        <Mark size={30} />
        <Text variant="xl">zeroed</Text>
      </Pressable>
      <Button label="Add an expense" variant="primary" full icon={<Plus size={20} color={c.onAccent} strokeWidth={2.5} />} onPress={() => router.push('/expense/new')} />
      <View style={{ gap: space[1] }}>
        {TABS.map((t) => {
          const active = path === t.href || (t.href !== '/account' && path.startsWith(t.href + '/'));
          const Icon = t.icon;
          return (
            <Pressable key={t.href} onPress={() => router.navigate(t.href as never)} accessibilityRole="link" aria-current={active ? 'page' : undefined}
              ring={radius.md}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space[3], height: 44, paddingHorizontal: space[3], borderRadius: radius.md,
                backgroundColor: active ? c.inkFill : pressed ? c.surface2 : 'transparent' })}>
              <Icon size={20} color={active ? c.onInk : c.text} />
              <Text variant="label" tone={active ? 'onInk' : 'default'} style={{ flex: 1 }}>{t.label}</Text>
              {t.href === '/activity' && unread > 0 && <Text variant="xs" tone={active ? 'onInk' : 'accent'}>{unread}</Text>}
            </Pressable>
          );
        })}
      </View>
      <View style={{ gap: space[1], flex: 1 }}>
        <Text variant="xs" tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 1.2, paddingHorizontal: space[3] }}>Your groups</Text>
        {groups.slice(0, 8).map(({ group }) => {
          const active = path.startsWith(`/groups/${group.id}`);
          return (
            <Pressable key={group.id} onPress={() => router.navigate(`/groups/${group.id}` as never)} accessibilityRole="link" ring={radius.md}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space[3], height: 44, paddingHorizontal: space[3], borderRadius: radius.md,
                backgroundColor: active ? c.surface2 : pressed ? c.surface2 : 'transparent' })}>
              <Avatar name={group.name} group={group.type} size={24} />
              <Text variant="sm" numberOfLines={1} style={{ flex: 1 }} weight={active ? '700' : '400'}>{group.name}</Text>
            </Pressable>
          );
        })}
      </View>
      {me && (
        <Pressable onPress={() => router.navigate('/account' as never)} accessibilityRole="link" ring={radius.md}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[1] }}>
          <Avatar name={me.name} uri={me.avatarUrl} size={32} />
          <Text variant="sm" numberOfLines={1} style={{ flex: 1 }}>{me.name}</Text>
        </Pressable>
      )}
    </View>
  );
}
