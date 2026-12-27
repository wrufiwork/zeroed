import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Plus, Search, UserPlus } from 'lucide-react-native';
import { myFriendRequests } from '@/data/api';
import { useAppState, useGroups, useMe, useOverall, usePeople } from '@/data/hooks';
import { OverallHero, RowBalance } from '@/components/Balances';
import { Panel, Screen } from '@/components/Screen';
import { useTabInset } from '@/components/AppShell';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Avatar, Button, IconButton, ListRow, SectionHeader } from '@/ui';

const TYPE_LABEL = { home: 'Home', trip: 'Trip', couple: 'Couple', other: 'Group' };
const SHOW = 5;

// Where the app opens: the overall balance, then the people and groups that
// matter most right now. Not a tab; the phone's Back button returns here.
export default function Home() {
  const { c } = useTheme();
  const me = useMe();
  const groups = useGroups();
  const people = usePeople();
  const overall = useOverall();
  const inset = useTabInset();
  const feed = useAppState().activity.length;
  const [asking, setAsking] = useState(0);
  const count = useCallback(() => { myFriendRequests().then((r) => setAsking(r.filter((x) => x.direction === 'received').length)).catch(() => {}); }, []);
  useFocusEffect(useCallback(() => { count(); const again = setTimeout(count, 3000); return () => clearTimeout(again); }, [count]));
  useEffect(count, [feed, count]);
  const first = me?.name.trim().split(/\s+/)[0] ?? '';
  // People with something open first (already sorted by size), then groups the same way.
  const topPeople = people.slice(0, SHOW);
  const topGroups = [...groups].sort((a, b) => Number(b.balances.length > 0) - Number(a.balances.length > 0)).slice(0, SHOW);
  const seeAll = (href: '/friends' | '/groups', n: number) =>
    <Button label={n > SHOW ? `See all ${n}` : 'See all'} size="sm" variant="ghost" onPress={() => router.navigate(href)} />;

  return (
    <Screen big title={first ? `Hi ${first}` : 'zeroed'} bottomInset={inset}
      right={<IconButton icon={Search} label="Search expenses" onPress={() => router.push('/search')} />}>
      <OverallHero {...overall} />
      {asking > 0 && (
        <Panel>
          <ListRow title={asking === 1 ? '1 friend request' : `${asking} friend requests`} subtitle="Tap to accept or decline"
            leading={<UserPlus size={22} color={c.accentText} />} onPress={() => router.navigate('/friends')} />
        </Panel>
      )}

      <Panel>
        <SectionHeader title="People" right={people.length ? seeAll('/friends', people.length) : undefined} />
        {topPeople.length ? topPeople.map(({ person, balances }) => (
          <ListRow key={person.id} title={person.name} subtitle={person.username ? `@${person.username}` : undefined}
            leading={<Avatar name={person.name} size={40} uri={person.avatarUrl} invited={person.status === 'invited'} />}
            trailing={<RowBalance balances={balances} them />} onPress={() => router.push(`/friends/${person.id}`)} />
        )) : (
          <View style={{ padding: space[4], paddingTop: 0 }}>
            <Button label="Find friends on zeroed" variant="secondary" full icon={<UserPlus size={18} color={c.text} />} onPress={() => router.push('/friends/find')} />
          </View>
        )}
      </Panel>

      <Panel>
        <SectionHeader title="Groups" right={groups.length ? seeAll('/groups', groups.length) : undefined} />
        {topGroups.length ? topGroups.map(({ group, balances, memberCount }) => (
          <ListRow key={group.id} title={group.name} subtitle={`${TYPE_LABEL[group.type]} · ${memberCount} ${memberCount === 1 ? 'person' : 'people'}`}
            leading={<Avatar name={group.name} group={group.type} size={40} />}
            trailing={<RowBalance balances={balances} />} onPress={() => router.push(`/groups/${group.id}`)} />
        )) : (
          <View style={{ padding: space[4], paddingTop: 0 }}>
            <Button label="Start a group" variant="secondary" full icon={<Plus size={18} color={c.text} />} onPress={() => router.push('/groups/new')} />
          </View>
        )}
      </Panel>
    </Screen>
  );
}
