import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Copy, Link2, LogOut, Share2, Trash2, UserPlus } from 'lucide-react-native';
import { addMember, deleteGroup, removeMember, updateGroup } from '@/data/api';
import { readContact } from '@/lib/contact';
import { copyInvite, inviteLink, shareInvite } from '@/lib/invite';
import { useAppState, useGroup } from '@/data/hooks';
import type { GroupType } from '@/data/types';
import { CurrencySheet } from '@/components/Pickers';
import { NotFound } from '@/components/NotFound';
import { Panel, Screen } from '@/components/Screen';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Avatar, Button, Confirm, IconButton, ListRow, SectionHeader, Segmented, Sheet, Text, TextField, Toast, Toggle } from '@/ui';

// S09
export default function GroupSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const s = useAppState();
  const data = useGroup(id);
  const [name, setName] = useState(data?.group.name ?? '');
  const [sheet, setSheet] = useState<null | 'add' | 'currency' | 'delete' | 'leave'>(null);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  if (!data || !data.isMember) return <NotFound what="group" />;
  const { group, members } = data;
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try { await fn(); setMsg(ok ? { kind: 'success', text: ok } : null); } catch (e) { setMsg({ kind: 'error', text: (e as Error).message }); }
  };
  const share = async () => { if ((await shareInvite(group)) === 'copied') setMsg({ kind: 'success', text: 'Invite link copied' }); };
  const copy = async () => { await copyInvite(group); setMsg({ kind: 'success', text: 'Invite link copied' }); };

  return (
    <Screen back title="Group settings">
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <Panel padded>
        <View style={{ paddingVertical: space[3], gap: space[4] }}>
          <TextField label="Group name" value={name} onChangeText={setName} maxLength={80}
            onBlur={() => name.trim() !== group.name && run(() => updateGroup(group.id, { name }), 'Name saved')} />
          <Segmented<GroupType> value={group.type} onChange={(t) => run(() => updateGroup(group.id, { type: t }))} options={[
            { value: 'home', label: 'Home' }, { value: 'trip', label: 'Trip' }, { value: 'couple', label: 'Couple' }, { value: 'other', label: 'Other' }]} />
        </View>
        <ListRow title="Currency" subtitle={`New expenses start in ${group.defaultCurrency}`} chevron onPress={() => setSheet('currency')} />
        <ListRow title="Simplify debts" subtitle="Fewer payments to settle. Nobody's total changes."
          trailing={<Toggle value={group.simplifyDebts} label="Simplify debts" onValueChange={(v) => run(() => updateGroup(group.id, { simplifyDebts: v }))} />} />
      </Panel>

      <Panel>
        <SectionHeader title={`People (${members.length})`} right={<IconButton icon={UserPlus} label="Add a person" onPress={() => setSheet('add')} />} />
        {members.map((m) => (
          <ListRow key={m.id} title={m.id === s.me ? `${m.name} (you)` : m.name} subtitle={m.status === 'invited' ? 'Invited' : m.email}
            leading={<Avatar name={m.name} uri={m.avatarUrl} size={40} invited={m.status === 'invited'} />}
            trailing={m.id !== s.me ? <Button label="Remove" size="sm" variant="ghost" onPress={() => setRemoving({ id: m.id, name: m.name })} /> : undefined} />
        ))}
        <ListRow title="Invite with a link" subtitle={inviteLink(group).replace(/^https:\/\//, '')} leading={<Link2 size={22} color={c.text} />}
          trailing={<View style={{ flexDirection: 'row', gap: space[1] }}>
            <IconButton icon={Copy} label="Copy invite link" onPress={copy} />
            <IconButton icon={Share2} label="Share invite link" onPress={share} />
          </View>} />
      </Panel>

      <Panel>
        <ListRow title="Leave group" leading={<LogOut size={22} color={c.text} />}
          onPress={() => setSheet('leave')} />
        <ListRow title="Delete group" destructive leading={<Trash2 size={22} color={c.danger} />} onPress={() => setSheet('delete')} />
      </Panel>
      <Text variant="xs" tone="muted">People can only be removed, or leave, once their balance here is zero.</Text>

      <Sheet visible={sheet === 'add'} title="Add a person" onClose={() => setSheet(null)}>
        <TextField label="Name" value={newName} onChangeText={setNewName} autoFocus />
        <TextField label="Email or phone (optional)" value={newEmail} onChangeText={setNewEmail} keyboardType="email-address" autoCapitalize="none"
          helper="With neither, they still get a place and can claim it from the invite link." />
        <Button label="Add to group" variant="primary" full onPress={() => run(async () => { await addMember(group.id, { name: newName, ...readContact(newEmail) }); setNewName(''); setNewEmail(''); setSheet(null); }, 'Added')} />
      </Sheet>
      <CurrencySheet visible={sheet === 'currency'} value={group.defaultCurrency} onClose={() => setSheet(null)}
        onPick={(x) => { run(() => updateGroup(group.id, { defaultCurrency: x })); setSheet(null); }} />
      <Confirm visible={!!removing} title={`Remove ${removing?.name.split(' ')[0] ?? ''} from ${group.name}?`} action="Remove" danger
        body="They stop seeing this group. Expenses they were in stay as they are. You can add them back later."
        onClose={() => setRemoving(null)}
        onConfirm={() => run(() => removeMember(group.id, removing!.id), `${removing!.name.split(' ')[0]} removed`)} />
      <Confirm visible={sheet === 'leave'} title={`Leave ${group.name}?`} action="Leave group" danger onClose={() => setSheet(null)}
        body="You stop seeing this group and its expenses. Someone in it can add you back."
        onConfirm={() => run(async () => { await removeMember(group.id, s.me!); router.replace('/groups'); })} />
      <Sheet visible={sheet === 'delete'} title={`Delete ${group.name}?`} onClose={() => setSheet(null)}>
        <Text tone="muted">It disappears for everyone. Anyone in it can restore it from the activity feed or Deleted items.</Text>
        <Button label="Delete group" variant="danger" full onPress={() => run(async () => { await deleteGroup(group.id); router.replace('/groups'); })} />
        <Button label="Keep it" variant="ghost" full onPress={() => setSheet(null)} />
      </Sheet>
    </Screen>
  );
}
