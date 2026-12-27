import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Search, UserPlus } from 'lucide-react-native';
import { myFriendRequests, respondFriendRequest } from '@/data/api';
import { useAppState, useOverall, usePeople } from '@/data/hooks';
import type { FriendRequest, Profile } from '@/data/types';
import { OverallHero, RowBalance } from '@/components/Balances';
import { Panel, Screen } from '@/components/Screen';
import { useTabInset } from '@/components/AppShell';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Avatar, Button, EmptyState, IconButton, ListRow, SectionHeader, Text } from '@/ui';

/** "@ali" for people with an account, "Not on zeroed yet" for names added by hand. */
const who = (p: Profile) => (p.username ? `@${p.username}` : p.status === 'invited' ? 'Not on zeroed yet' : undefined);

// S13, with the S05 overall summary, friend requests, and finding people on zeroed.
export default function Friends() {
  const { c } = useTheme();
  const people = usePeople();
  const overall = useOverall();
  const inset = useTabInset();
  const feed = useAppState().activity.length;
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const fetchNow = useCallback(() => { myFriendRequests().then(setRequests).catch(() => {}); }, []);
  // Right after the app opens, sign-in may still be restoring and the first
  // answer can come back empty: ask again shortly, then every 15 s while here.
  useFocusEffect(useCallback(() => {
    fetchNow();
    const again = setTimeout(fetchNow, 3000);
    const every = setInterval(fetchNow, 15000);
    return () => { clearTimeout(again); clearInterval(every); };
  }, [fetchNow]));
  useEffect(fetchNow, [feed, fetchNow]); // a new request arrives through the activity feed
  const answer = async (r: FriendRequest, accept: boolean) => {
    setBusy(r.id);
    try { await respondFriendRequest(r.id, accept); } catch { /* the list below shows the truth */ }
    fetchNow(); setBusy(null);
  };
  const open = people.filter((p) => p.balances.length);
  const settled = people.filter((p) => !p.balances.length);
  const received = requests.filter((r) => r.direction === 'received');
  const sent = requests.filter((r) => r.direction === 'sent');

  return (
    <Screen big title="Friends" bottomInset={inset}
      right={<>
        <IconButton icon={Search} label="Find friends on zeroed" onPress={() => router.push('/friends/find')} />
        <IconButton icon={UserPlus} label="Add a friend" variant="filled" onPress={() => router.push('/friends/add')} />
      </>}>
      <OverallHero {...overall} />

      {received.length > 0 && (
        <Panel>
          <SectionHeader title={`Friend requests (${received.length})`} />
          {received.map((r) => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3] }}>
              <Avatar name={r.name} size={40} uri={r.avatarUrl} />
              <View style={{ flex: 1 }}>
                <Text variant="label" numberOfLines={1}>{r.name}</Text>
                <Text variant="xs" tone="muted">{r.username ? `@${r.username} wants to be friends` : 'Wants to be friends'}</Text>
              </View>
              <Button label="Accept" size="sm" variant="primary" loading={busy === r.id} onPress={() => answer(r, true)} />
              <Button label="Decline" size="sm" variant="ghost" onPress={() => answer(r, false)} />
            </View>
          ))}
        </Panel>
      )}

      <Button label="Find friends on zeroed" variant="secondary" full icon={<Search size={18} color={c.text} />} onPress={() => router.push('/friends/find')} />

      {people.length === 0 ? (
        <Panel><EmptyState title="No friends here yet" body="Find friends who use zeroed by their email or @username, or add someone by name. They do not need the app to be added."
          action={{ label: 'Find friends', onPress: () => router.push('/friends/find') }} /></Panel>
      ) : (
        <>
          {open.length > 0 && (
            <Panel>
              <SectionHeader title="Balances" />
              {open.map(({ person, balances }) => (
                <ListRow key={person.id} title={person.name} subtitle={who(person)}
                  leading={<Avatar name={person.name} size={40} uri={person.avatarUrl} invited={person.status === 'invited'} />}
                  trailing={<RowBalance balances={balances} them />} onPress={() => router.push(`/friends/${person.id}`)} />
              ))}
            </Panel>
          )}
          {settled.length > 0 && (
            <Panel>
              <SectionHeader title="Settled up" />
              {settled.map(({ person }) => (
                <ListRow key={person.id} title={person.name} subtitle={who(person)}
                  leading={<Avatar name={person.name} size={40} uri={person.avatarUrl} invited={person.status === 'invited'} />}
                  trailing={<RowBalance balances={[]} them />} onPress={() => router.push(`/friends/${person.id}`)} />
              ))}
            </Panel>
          )}
        </>
      )}

      {sent.length > 0 && (
        <Panel>
          <SectionHeader title="Waiting for an answer" />
          {sent.map((r) => (
            <ListRow key={r.id} title={r.name} subtitle={r.username ? `@${r.username}` : undefined}
              leading={<Avatar name={r.name} size={40} uri={r.avatarUrl} />}
              trailing={<Button label="Cancel" size="sm" variant="ghost" loading={busy === r.id} onPress={() => answer(r, false)} />} />
          ))}
        </Panel>
      )}
    </Screen>
  );
}
