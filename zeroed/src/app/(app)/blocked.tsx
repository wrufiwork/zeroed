import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { myBlocks, unblockUser } from '@/data/api';
import { Panel, Screen } from '@/components/Screen';
import { Avatar, Button, Confirm, EmptyState, ListRow, Text } from '@/ui';

type Blocked = { id: string; name: string; username?: string; avatarUrl?: string };

// People you blocked. Unblocking lets them find you and send requests again, and shows shared groups again.
export default function BlockedPeople() {
  const [list, setList] = useState<Blocked[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState<Blocked | null>(null);
  const load = useCallback(() => { myBlocks().then(setList).catch(() => setList([])); }, []);
  useFocusEffect(load);
  return (
    <Screen back title="Blocked people">
      <Text variant="sm" tone="muted">Blocked people cannot find you or send you requests, and you get no notifications or activity from them. Groups you share with them are hidden from your list.</Text>
      {list && !list.length ? (
        <Panel><EmptyState title="Nobody is blocked" body="You can block someone from their page in Friends." /></Panel>
      ) : list ? (
        <Panel>
          {list.map((p) => (
            <ListRow key={p.id} title={p.name} subtitle={p.username ? `@${p.username}` : undefined} leading={<Avatar name={p.name} uri={p.avatarUrl} size={40} />}
              trailing={<Button label="Unblock" size="sm" variant="secondary" loading={busy === p.id}
                onPress={() => setAsking(p)} />} />
          ))}
        </Panel>
      ) : null}
      <Confirm visible={!!asking} title={`Unblock ${asking?.name ?? ''}?`} action="Unblock" onClose={() => setAsking(null)}
        body="They can find you and send you friend requests again, and groups you share show again. They are not told."
        onConfirm={async () => { const p = asking!; setBusy(p.id); try { await unblockUser(p.id); } finally { setBusy(null); load(); } }} />
    </Screen>
  );
}
