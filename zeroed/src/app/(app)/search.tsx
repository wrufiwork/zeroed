import { useDeferredValue, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useAppState } from '@/data/hooks';
import { ExpenseList } from '@/components/ExpenseList';
import { Panel, Screen } from '@/components/Screen';
import { space } from '@/theme/tokens';
import { Button, EmptyState, Text, TextField } from '@/ui';
import { desc } from '@/lib/order';

// S24. Free here; a paid feature on the original (fixes.md).
export default function Search() {
  const s = useAppState();
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const deferred = useDeferredValue(q);
  const myGroups = useMemo(() => s.members.filter((m) => m.profileId === s.me && !m.leftAt).map((m) => m.groupId).filter((g) => !s.groups[g]?.deletedAt), [s]);
  const results = useMemo(() => {
    const term = deferred.trim().toLowerCase();
    if (!term) return [];
    const mine = new Set(myGroups);
    return Object.values(s.expenses).filter((e) => !e.deletedAt
      && (e.groupId ? mine.has(e.groupId) : e.shares.some((x) => x.profileId === s.me))
      && (!group || e.groupId === group)
      && (e.description.toLowerCase().includes(term) || (e.notes ?? '').toLowerCase().includes(term)
        || e.shares.some((x) => s.profiles[x.profileId]?.name.toLowerCase().includes(term))
        || (e.cost / 100).toFixed(2).includes(term)))
      .sort((a, b) => desc(a.date, b.date)).slice(0, 200);
  }, [deferred, group, s, myGroups]);

  return (
    <Screen back title="Search">
      <TextField label="Search expenses" value={q} onChangeText={setQ} placeholder="Description, note, name or amount" autoFocus returnKeyType="search" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        <Button size="sm" label="All groups" variant={group === null ? 'ink' : 'secondary'} onPress={() => setGroup(null)} />
        {myGroups.map((g) => <Button key={g} size="sm" label={s.groups[g].name} variant={group === g ? 'ink' : 'secondary'} onPress={() => setGroup(g)} />)}
      </View>
      {!q.trim() ? <Text tone="muted">Search every expense you are part of.</Text>
        : results.length === 0 ? <Panel><EmptyState title="No matches" body={`Nothing matches "${q.trim()}". Try fewer words.`} /></Panel>
          : <>
            <Text variant="label" tone="muted" accessibilityLiveRegion="polite">{`${results.length} found`}</Text>
            <ExpenseList expenses={results} me={s.me!} profiles={s.profiles} />
          </>}
    </Screen>
  );
}
