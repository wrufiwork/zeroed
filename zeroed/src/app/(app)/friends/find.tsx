import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Search, UserCheck, UserPlus } from 'lucide-react-native';
import { findPerson, respondFriendRequest, sendFriendRequest, myFriendRequests, isRemote } from '@/data/api';
import type { FoundPerson } from '@/data/types';
import { Panel, Screen } from '@/components/Screen';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Avatar, Button, Text, TextField } from '@/ui';

// Find someone who uses zeroed by their exact email or @username, and send a friend request.
// Exact matches only: nobody can browse the list of users.
export default function FindFriend() {
  const { c } = useTheme();
  const [handle, setHandle] = useState('');
  const [found, setFound] = useState<FoundPerson | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const search = async () => {
    setMsg(null); setBusy(true);
    try { setFound(await findPerson(handle)); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(false);
  };
  const ask = async (p: FoundPerson) => {
    setBusy(true); setMsg(null);
    try {
      if (p.request === 'received') {
        const r = (await myFriendRequests()).find((x) => x.person === p.id && x.direction === 'received');
        if (r) await respondFriendRequest(r.id, true);
        setFound({ ...p, isFriend: true, request: null });
        setMsg({ ok: true, text: `You and ${p.name.split(' ')[0]} are now friends.` });
      } else {
        const r = await sendFriendRequest(p.id);
        setFound({ ...p, isFriend: r === 'friends', request: r === 'sent' ? 'sent' : null });
        setMsg({ ok: true, text: r === 'friends' ? `You and ${p.name.split(' ')[0]} are now friends.` : `Request sent. ${p.name.split(' ')[0]} sees it on their Friends tab.` });
      }
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(false);
  };

  return (
    <Screen back title="Find friends">
      <Text tone="muted">Type their email or their @username. Only an exact match shows up, so nobody can look through the list of people on zeroed.</Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space[2] }}>
        <View style={{ flex: 1 }}>
          <TextField label="Email or @username" value={handle} onChangeText={(t) => { setHandle(t); setFound(undefined); setMsg(null); }}
            autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder="ali@example.com or @ali" onSubmitEditing={search} returnKeyType="search" />
        </View>
        <Button label="Search" variant="secondary" icon={<Search size={18} color={c.text} />} loading={busy && found === undefined} onPress={search} />
      </View>

      {found === null && (
        <Panel padded>
          <View style={{ paddingVertical: space[3], gap: space[2] }}>
            <Text variant="label">Nobody with that email or username</Text>
            <Text variant="sm" tone="muted">Check the spelling. If they are not on zeroed yet, you can still add them by name and share a group invite link.</Text>
            <Button label="Add them by name instead" variant="secondary" onPress={() => router.push('/friends/add')} />
          </View>
        </Panel>
      )}
      {found ? (
        <Panel padded>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3] }}>
            <Avatar name={found.name} size={56} uri={found.avatarUrl} zoom />
            <View style={{ flex: 1 }}>
              <Text variant="lg">{found.name}</Text>
              {found.username ? <Text variant="sm" tone="muted">{`@${found.username}`}</Text> : null}
            </View>
          </View>
          <View style={{ paddingBottom: space[3] }}>
            {found.isFriend ? (
              <Button label="Friends" variant="secondary" full icon={<UserCheck size={18} color={c.text} />} onPress={() => router.push(`/friends/${found.id}`)} />
            ) : found.request === 'sent' ? (
              <Button label="Request sent" variant="secondary" full onPress={() => {}} />
            ) : (
              <Button label={found.request === 'received' ? 'Accept their request' : 'Send friend request'} variant="primary" full loading={busy}
                icon={<UserPlus size={18} color={c.onAccent} />} onPress={() => ask(found)} />
            )}
          </View>
        </Panel>
      ) : null}
      {msg ? <Text variant="sm" tone={msg.ok ? 'success' : 'danger'} accessibilityLiveRegion="polite">{msg.text}</Text> : null}
      {!isRemote ? <Text variant="xs" tone="faint">Demo: try bilal@example.com. In the demo there is no one to accept, so you become friends at once.</Text> : null}
    </Screen>
  );
}
