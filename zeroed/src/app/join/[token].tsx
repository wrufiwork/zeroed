import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { claimPlaceholder, groupPreview, isRemote, joinGroup } from '@/data/api';
import type { GroupPreview } from '@/data/local';
import { useAppState } from '@/data/hooks';
import { getState } from '@/data/store';
import { Panel, Screen } from '@/components/Screen';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Avatar, Button, EmptyState, ListRow, Text } from '@/ui';

// S23. Opened from an invite link. You cannot see the group until you join,
// so the preview comes from group_preview(token).
export default function Join() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { c } = useTheme();
  const s = useAppState();
  const [preview, setPreview] = useState<GroupPreview | null | undefined>(undefined);
  const [joined, setJoined] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!s.me) return; // signed-out people see the sign-up prompt instead
    groupPreview(token).then(setPreview).catch(() => setPreview(null));
  }, [token, s.me]);

  // Name-only spots someone made for a person without an email: "is one of these you?"
  const spots = joined ? s.members.filter((m) => m.groupId === joined && !m.leftAt).map((m) => s.profiles[m.profileId])
    .filter((p) => p && p.status === 'invited' && !p.email) : [];

  const join = async () => {
    setBusy(true); setError('');
    try {
      const g = await joinGroup(token);
      const st = getState();
      const hasSpots = st.members.some((m) => m.groupId === g && !m.leftAt && st.profiles[m.profileId]?.status === 'invited' && !st.profiles[m.profileId]?.email);
      if (isRemote && hasSpots) setJoined(g); else router.replace(`/groups/${g}`);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  if (!s.me) {
    return (
      <Screen footer={<View style={{ gap: space[2] }}>
        <Button label="Create an account to join" variant="primary" size="lg" full onPress={() => router.push('/sign-up')} />
        <Button label="I have an account" variant="secondary" size="lg" full onPress={() => router.push('/log-in')} />
      </View>}>
        <View style={{ gap: space[3], paddingTop: space[9] }}>
          <Text variant="display">You have been invited</Text>
          <Text tone="muted">Sign up or log in, then open the link again to join the group.</Text>
        </View>
      </Screen>
    );
  }
  if (preview === undefined) return <Screen><ActivityIndicator color={c.accent} style={{ marginTop: space[10] }} /></Screen>;
  if (preview === null) return <Screen back><Panel><EmptyState title="This link has expired" body="Ask someone in the group to send you a new invite link." /></Panel></Screen>;

  if (joined && spots.length) {
    return (
      <Screen title="Is one of these you?" footer={<Button label="None of these, continue" variant="ghost" full onPress={() => router.replace(`/groups/${joined}`)} />}>
        <Text tone="muted">Someone added these people by name only. If one is you, everything they were part of moves to your account.</Text>
        {spots.map((p) => (
          <ListRow key={p.id} title={p.name} leading={<Avatar name={p.name} invited size={40} />} chevron
            onPress={async () => { try { await claimPlaceholder(p.id); router.replace(`/groups/${joined}`); } catch (e) { setError((e as Error).message); } }} />
        ))}
        {error ? <Text tone="danger">{error}</Text> : null}
      </Screen>
    );
  }

  const already = s.members.some((m) => m.groupId === preview.id && m.profileId === s.me && !m.leftAt);
  return (
    <Screen footer={<Button label={already ? 'Open the group' : 'Join group'} variant="primary" size="lg" full loading={busy}
      onPress={already ? () => router.replace(`/groups/${preview.id}`) : join} />}>
      <View style={{ alignItems: 'center', gap: space[4], paddingTop: space[9] }}>
        <Avatar name={preview.name} group={preview.type} size={88} />
        <Text variant="display" align="center">{preview.name}</Text>
        <Text tone="muted" align="center">{`${preview.memberCount} ${preview.memberCount === 1 ? 'person is' : 'people are'} sharing costs here. ${already ? 'You are already in.' : 'You have been invited.'}`}</Text>
        {error ? <Text tone="danger">{error}</Text> : null}
      </View>
    </Screen>
  );
}
