import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { BarChart3, Ban, BellRing, Flag, HandCoins, Plus, Share2, Sigma, UserMinus } from 'lucide-react-native';
import { Platform, ScrollView, Share, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { blockUser, removeFriend, reportUser, sendReminder, unblockUser } from '@/data/api';
import type { ReportReason } from '@/data/types';
import { useAppState, useFriend } from '@/data/hooks';
import { formatMoney } from '@/lib/money';
import { ExpenseList } from '@/components/ExpenseList';
import { MathSheet } from '@/components/MathSheet';
import { NotFound } from '@/components/NotFound';
import { Panel, Screen } from '@/components/Screen';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Avatar, Button, Confirm, EmptyState, ListRow, Money, SectionHeader, Segmented, Sheet, Text, TextField, Toast, Toggle } from '@/ui';

// S15. Blocking (and removing someone you share no group with) can hide their profile from you,
// so those actions go on to Blocked people or Friends, where the result is visible.
export default function Friend() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const s = useAppState();
  const data = useFriend(id);
  const [math, setMath] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | 'remove' | 'block' | 'report' | 'remind' | 'unblock'>(null);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState<ReportReason>('spam');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  if (!data || id === s.me) return <NotFound what="person" />;
  const { person, balances, groups, expenses } = data;
  const first = person.name.split(' ')[0];
  const [fa, fb] = [s.me!, person.id].sort();
  const isFriend = s.friendships.some((f) => f.a === fa && f.b === fb && !f.deletedAt);
  const isBlocked = (s.blocked ?? []).includes(person.id);
  const owedToMe = balances.find((b) => b.amount > 0);
  const hasAccount = person.status === 'active';
  // Every group you are both in, with or without a balance.
  const mine = new Set(s.members.filter((m) => m.profileId === s.me && !m.leftAt).map((m) => m.groupId));
  const shared = [...new Set(s.members.filter((m) => m.profileId === person.id && !m.leftAt && mine.has(m.groupId)).map((m) => m.groupId))]
    .map((g) => s.groups[g]).filter((g) => g && !g.deletedAt);
  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await fn(); setMsg({ kind: 'success', text: done }); setSheet(null); } catch (e) { setMsg({ kind: 'error', text: (e as Error).message }); }
    setBusy(false);
  };

  return (
    <Screen back title=""
      footer={<Button label="Add an expense" variant="primary" size="lg" full icon={<Plus size={20} color={c.onAccent} />}
        onPress={() => router.push({ pathname: '/expense/new', params: { friend: person.id } })} />}>
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[4] }}>
        <Avatar name={person.name} uri={person.avatarUrl} size={88} zoom invited={person.status === 'invited'} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="xl" accessibilityRole="header" numberOfLines={2}>{person.name}</Text>
          {person.username ? <Text variant="sm" tone="accent">{`@${person.username}`}</Text> : null}
          <Text variant="sm" tone="muted">{person.status === 'invited' ? 'Not on zeroed yet' : person.status === 'deleted' ? 'Account deleted' : isBlocked ? 'Blocked' : person.email ?? ''}</Text>
        </View>
      </View>
      {/* Where you stand with them, then what you can do about it. */}
      <View style={{ backgroundColor: !balances.length ? c.surface : balances[0].amount > 0 ? c.owedSoft : c.oweSoft, borderRadius: radius.xl, padding: space[5], gap: space[4] }}>
        {balances.length === 0 ? <Text variant="lg">{`You and ${first} are even.`}</Text> : balances.map((b) => (
          <Text key={b.currency} variant="lg" tone={b.amount > 0 ? 'owed' : 'owe'}>
            {b.amount > 0 ? `${first} owes you ${formatMoney(b.amount, b.currency)}` : `You owe ${first} ${formatMoney(b.amount, b.currency)}`}
          </Text>
        ))}
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <View style={{ flex: 1 }}><Button label="Settle up" variant="ink" full icon={<HandCoins size={18} color={c.onInk} />}
            onPress={() => router.push({ pathname: '/settle', params: { friend: person.id } })} /></View>
          {owedToMe ? <View style={{ flex: 1 }}><Button label="Remind" variant="primary" full icon={<BellRing size={18} color={c.onAccent} />}
            onPress={() => { setNote(`Hi ${first}, a friendly reminder: you owe me ${formatMoney(owedToMe.amount, owedToMe.currency)} on zeroed. Thanks!`); setSheet('remind'); }} /></View> : null}
        </View>
      </View>
      {balances.length > 0 || expenses.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space[2] }}>
          {balances.length > 0 && <Button label="Show the math" variant="secondary" icon={<Sigma size={18} color={c.text} />} onPress={() => setMath(balances[0].currency)} />}
          {expenses.length > 0 && <Button label="Charts" variant="secondary" icon={<BarChart3 size={18} color={c.text} />} onPress={() => router.push(`/friends/charts/${person.id}`)} />}
        </ScrollView>
      ) : null}
      {groups.length > 0 && (
        <Panel>
          <SectionHeader title="Where it comes from" />
          {groups.map((g) => (
            <ListRow key={g.group?.id ?? 'none'} title={g.group?.name ?? 'Not in a group'} leading={g.group ? <Avatar name={g.group.name} group={g.group.type} size={40} /> : undefined}
              trailing={<Money amount={g.balances[0].amount} code={g.balances[0].currency} more={g.balances.length - 1} caption={g.balances[0].amount > 0 ? 'owes you' : 'you owe'} />}
              onPress={g.group ? () => router.push(`/groups/${g.group!.id}`) : undefined} />
          ))}
        </Panel>
      )}
      <Panel>
        <SectionHeader title={`Groups you share (${shared.length})`} />
        {shared.length ? shared.map((g) => (
          <ListRow key={g.id} title={g.name} subtitle={`${s.members.filter((m) => m.groupId === g.id && !m.leftAt).length} people`}
            leading={<Avatar name={g.name} group={g.type} size={40} />} chevron onPress={() => router.push(`/groups/${g.id}`)} />
        )) : <Text variant="sm" tone="muted" style={{ paddingHorizontal: space[4], paddingBottom: space[4] }}>{`You are not in any group with ${first}.`}</Text>}
      </Panel>
      {expenses.length === 0 ? (
        <Panel><EmptyState title="Nothing shared yet" body={`Expenses with ${first}, in groups or just between you, show up here.`} /></Panel>
      ) : <ExpenseList expenses={expenses} me={s.me!} profiles={s.profiles} />}
      <Panel>
        <SectionHeader title="Manage" />
        {isFriend ? (
          <ListRow title="Remove from friends" subtitle={`Remove ${first} from your friends list`} leading={<UserMinus size={22} color={c.text} />} onPress={() => setSheet('remove')} />
        ) : null}
        {hasAccount ? (isBlocked ? (
          <ListRow title="Unblock" subtitle={`Let ${first} find you and send requests again`} leading={<Ban size={22} color={c.text} />}
            onPress={() => setSheet('unblock')} />
        ) : (
          <ListRow title="Block" destructive subtitle="Remove from friends, hide the groups you share, and stop notifications from them"
            leading={<Ban size={22} color={c.danger} />} onPress={() => setSheet('block')} />
        )) : null}
        {hasAccount ? (
          <ListRow title="Report" destructive subtitle="Tell us about spam, harassment or a fake account" leading={<Flag size={22} color={c.danger} />} onPress={() => setSheet('report')} />
        ) : null}
      </Panel>

      <Sheet visible={sheet === 'remind'} title={`Remind ${first}`} onClose={() => setSheet(null)}>
        <Text tone="muted">{hasAccount ? `${first} gets a notification with your message. You can change it first.` : `${first} is not on zeroed yet, so share your message by WhatsApp, SMS or any app.`}</Text>
        <TextField label="Message" value={note} onChangeText={setNote} multiline maxLength={280} helper={`${note.length} of 280`} />
        {hasAccount ? <Button label="Send in zeroed" variant="primary" full loading={busy} icon={<BellRing size={18} color={c.onAccent} />}
          onPress={() => act(() => sendReminder(person.id, note), `Reminder sent to ${first}.`)} /> : null}
        <Button label="Share by WhatsApp, SMS or another app" variant={hasAccount ? 'secondary' : 'primary'} full icon={<Share2 size={18} color={hasAccount ? c.text : c.onAccent} />}
          onPress={async () => {
            if (Platform.OS === 'web') { await Clipboard.setStringAsync(note); setMsg({ kind: 'success', text: 'Message copied. Paste it in any chat.' }); setSheet(null); }
            else { await Share.share({ message: note }); setSheet(null); }
          }} />
      </Sheet>
      <Sheet visible={sheet === 'remove'} title={`Remove ${first} from friends?`} onClose={() => setSheet(null)}>
        <Text tone="muted">{`${first} will no longer be on your friends list. Groups and expenses you share stay as they are, and you can add ${first} again later.`}</Text>
        <Button label="Remove from friends" variant="danger" full loading={busy} onPress={() => act(async () => { await removeFriend(person.id); if (!shared.length) router.replace('/friends'); }, `${first} was removed from your friends.`)} />
        <Button label="Keep as friend" variant="ghost" full onPress={() => setSheet(null)} />
      </Sheet>
      <Sheet visible={sheet === 'block'} title={`Block ${first}?`} onClose={() => setSheet(null)}>
        <Text tone="muted">{`${first} is removed from your friends, the groups you share are hidden from your list, and you get no notifications or activity from them. They cannot find you or send you requests. They are not told. Money already shared still counts.`}</Text>
        <Button label="Block" variant="danger" full loading={busy} onPress={() => act(async () => { await blockUser(person.id); router.replace('/blocked'); }, `${first} is blocked.`)} />
        <Button label="Cancel" variant="ghost" full onPress={() => setSheet(null)} />
      </Sheet>
      <Sheet visible={sheet === 'report'} title={`Report ${first}`} onClose={() => setSheet(null)}>
        <Text tone="muted">{`Tell us what is wrong. We review every report and may remove accounts that break the Terms. ${first} is not told who reported them.`}</Text>
        <Segmented<ReportReason> value={reason} onChange={setReason} options={[
          { value: 'spam', label: 'Spam' }, { value: 'harassment', label: 'Harassment' }, { value: 'fake', label: 'Fake account' },
          { value: 'inappropriate', label: 'Inappropriate' }, { value: 'other', label: 'Other' }]} />
        <TextField label="What happened (optional)" value={details} onChangeText={setDetails} multiline maxLength={1000} />
        <ListRow title={`Also block ${first}`} trailing={<Toggle value={alsoBlock} onValueChange={setAlsoBlock} label={`Also block ${first}`} />} />
        <Button label="Send report" variant="danger" full loading={busy} onPress={() => act(async () => {
          await reportUser(person.id, reason, details);
          setDetails('');
          if (alsoBlock && !isBlocked) { await blockUser(person.id); router.replace('/blocked'); }
        }, alsoBlock ? `Thanks. We will review it, and ${first} is blocked.` : 'Thanks. We will review it.')} />
      </Sheet>
      {math && <MathSheet visible onClose={() => setMath(null)} me={s.me!} other={person.id} expenses={expenses} currency={math} profiles={s.profiles}
        simplified={expenses.some((e) => e.groupId && s.groups[e.groupId]?.simplifyDebts)} />}
      <Confirm visible={sheet === 'unblock'} title={`Unblock ${first}?`} action="Unblock" onClose={() => setSheet(null)}
        body={`${first} can find you and send you friend requests again, and groups you share show again. They are not told.`}
        onConfirm={() => act(() => unblockUser(person.id), `${first} is unblocked.`)} />
    </Screen>
  );
}
