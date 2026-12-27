import { useCallback, useState, type ReactNode } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { deleteExpense, deleteGroup, markActivityRead } from '@/data/api';
import { useActivity, useAppState } from '@/data/hooks';
import type { Activity } from '@/data/types';
import { ago, byMonth } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { Panel, Screen } from '@/components/Screen';
import { useTabInset } from '@/components/AppShell';
import { ActivityRow, Avatar, Button, EmptyState, Mark, Pressable, SectionHeader, Text } from '@/ui';

const B = ({ children }: { children: ReactNode }) => <Text variant="sm" weight="700">{children}</Text>;

// S16
export default function ActivityScreen() {
  const s = useAppState();
  const { items } = useActivity();
  const inset = useTabInset();
  const [readAt] = useState(s.activityReadAt);
  const [limit, setLimit] = useState(30); // the feed can hold 500: draw the newest 30, then 50 more at a time
  useFocusEffect(useCallback(() => { markActivityRead(); }, []));
  const who = (a: Activity) => (a.actorId === null ? 'zeroed' : a.actorId === s.me ? 'You' : s.profiles[a.actorId]?.name.split(' ')[0] ?? 'Someone');
  const where = (a: Activity) => (a.groupId && s.groups[a.groupId] ? <> in <B>{s.groups[a.groupId].name}</B></> : null);

  const sentence = (a: Activity) => {
    const d = String(a.payload.description ?? '');
    switch (a.type) {
      case 'expense_added': return a.payload.recurring ? <>Repeating bill <B>{d}</B> was added{where(a)}</> : <><B>{who(a)}</B> added <B>{d}</B>{where(a)}</>;
      case 'expense_updated': return <><B>{who(a)}</B> edited <B>{d}</B>{where(a)}</>;
      case 'expense_deleted': return <><B>{who(a)}</B> deleted <B>{d}</B>{where(a)}</>;
      case 'expense_restored': return <><B>{who(a)}</B> restored <B>{d}</B>{where(a)}</>;
      case 'payment_added': return <><B>{who(a)}</B> recorded a payment{where(a)}: <B>{d}</B></>;
      case 'comment_added': return <><B>{who(a)}</B> commented on <B>{d}</B>: {String(a.payload.body ?? '')}</>;
      case 'member_added': return <><B>{who(a)}</B> added <B>{String(a.payload.name ?? 'someone')}</B>{where(a)}</>;
      case 'member_removed': return <><B>{who(a)}</B> removed <B>{String(a.payload.name ?? 'someone')}</B>{where(a)}</>;
      case 'group_created': return <><B>{who(a)}</B> created <B>{String(a.payload.name ?? 'a group')}</B></>;
      case 'group_updated': return a.payload.imported
        ? <><B>{who(a)}</B> imported {String(a.payload.imported)} expenses from {String(a.payload.source ?? 'a file')}{where(a)}</>
        : <><B>{who(a)}</B> changed the settings{where(a)}</>;
      case 'group_deleted': return <><B>{who(a)}</B> deleted the group <B>{String(a.payload.name ?? '')}</B></>;
      case 'group_restored': return <><B>{who(a)}</B> restored the group <B>{String(a.payload.name ?? '')}</B></>;
      case 'friend_added': return <><B>{who(a)}</B> added <B>{String(a.payload.name ?? 'a friend')}</B> as a friend</>;
      case 'payment_reminder': return <><B>{who(a)}</B> sent you a reminder: {String(a.payload.message ?? '')}</>;
      case 'friend_requested': return <><B>{String(a.payload.name ?? 'Someone')}</B> sent you a friend request</>;
      case 'simplify_changed': return <><B>{who(a)}</B> turned simplify debts {a.payload.on ? 'on' : 'off'}{where(a)}</>;
    }
  };

  const restore = (a: Activity) => {
    if (a.type === 'expense_deleted' && a.expenseId && s.expenses[a.expenseId]?.deletedAt)
      return <Button label="Restore" size="sm" variant="secondary" onPress={() => deleteExpense(a.expenseId!, true)} />;
    if (a.type === 'group_deleted' && a.groupId && s.groups[a.groupId]?.deletedAt)
      return <Button label="Restore group" size="sm" variant="secondary" onPress={() => deleteGroup(a.groupId!, true)} />;
    return undefined;
  };

  const delta = (a: Activity) => {
    const e = a.expenseId ? s.expenses[a.expenseId] : undefined;
    if (!e || a.type === 'expense_deleted') return undefined;
    const sh = e.shares.find((x) => x.profileId === s.me);
    return sh ? { amount: sh.paid - sh.owed, code: e.currency } : undefined;
  };

  return (
    <Screen big title="Activity" bottomInset={inset}>
      {items.length === 0 ? (
        <Panel><EmptyState title="Quiet so far" body="When anyone adds, edits or pays in your groups, it shows up here." /></Panel>
      ) : byMonth(items.slice(0, limit), (a) => a.at.slice(0, 10)).map((m) => (
        <Panel key={m.title}>
          <SectionHeader title={m.title} />
          {m.items.map((a) => (
            <Pressable key={a.id} accessibilityRole={a.expenseId ? 'button' : undefined}
              onPress={a.expenseId ? () => router.push(`/expense/${a.expenseId}`) : a.groupId ? () => router.push(`/groups/${a.groupId}`) : a.type === 'friend_requested' ? () => router.push('/friends') : a.type === 'payment_reminder' && a.actorId ? () => router.push(`/friends/${a.actorId}`) : undefined}>
              <ActivityRow avatar={a.actorId ? <Avatar name={s.profiles[a.actorId]?.name ?? '?'} uri={s.profiles[a.actorId]?.avatarUrl} size={40} /> : <Mark size={36} />}
                when={ago(a.at)} unread={a.at > readAt && a.actorId !== s.me} delta={delta(a)} action={restore(a)}>
                {sentence(a)}
                {a.type === 'payment_added' && a.payload.cost ? ` ${formatMoney(Number(a.payload.cost), String(a.payload.currency))}` : ''}
              </ActivityRow>
            </Pressable>
          ))}
        </Panel>
      ))}
      {items.length > limit ? <Button label={`Show older activity (${items.length - limit} more)`} variant="secondary" full onPress={() => setLimit((n) => n + 50)} /> : null}
    </Screen>
  );
}
