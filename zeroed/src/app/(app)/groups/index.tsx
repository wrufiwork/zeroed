import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Plus, Search } from 'lucide-react-native';
import { useGroups, useOverall } from '@/data/hooks';
import { OverallHero, RowBalance } from '@/components/Balances';
import { Panel, Screen } from '@/components/Screen';
import { useTabInset } from '@/components/AppShell';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Avatar, Button, EmptyState, IconButton, ListRow, Segmented } from '@/ui';

const TYPE_LABEL = { home: 'Home', trip: 'Trip', couple: 'Couple', other: 'Group' };

// S06 (with the S05 overall summary on top)
export default function Groups() {
  const { c } = useTheme();
  const groups = useGroups();
  const overall = useOverall();
  const inset = useTabInset();
  const [filter, setFilter] = useState<'all' | 'open'>('all');
  const shown = filter === 'open' ? groups.filter((g) => g.balances.length) : groups;
  return (
    <Screen big title="Groups" bottomInset={inset}
      right={<>
        <IconButton icon={Search} label="Search expenses" onPress={() => router.push('/search')} />
        <IconButton icon={Plus} label="New group" variant="filled" onPress={() => router.push('/groups/new')} />
      </>}>
      <OverallHero {...overall} />
      {groups.length === 0 ? (
        <Panel>
          <EmptyState title="No groups yet" body="Make one for your flat, a trip, or anything you share. Add people now or later."
            action={{ label: 'Start a group', onPress: () => router.push('/groups/new') }} />
        </Panel>
      ) : (
        <>
          <Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All groups' }, { value: 'open', label: 'With balances' }]} />
          <Panel>
            {shown.map(({ group, balances, memberCount }) => (
              <ListRow key={group.id} title={group.name} subtitle={`${TYPE_LABEL[group.type]} · ${memberCount} ${memberCount === 1 ? 'person' : 'people'}`}
                leading={<Avatar name={group.name} group={group.type} size={56} />}
                trailing={<RowBalance balances={balances} />}
                onPress={() => router.push(`/groups/${group.id}`)} />
            ))}
            {!shown.length && <View style={{ padding: space[5] }}><Button label="Everything is settled. Show all groups" variant="ghost" onPress={() => setFilter('all')} /></View>}
          </Panel>
          <Button label="Start a new group" variant="secondary" full icon={<Plus size={18} color={c.text} />} onPress={() => router.push('/groups/new')} />
        </>
      )}
    </Screen>
  );
}
