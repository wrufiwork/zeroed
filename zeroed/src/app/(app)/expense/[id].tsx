import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Pencil, Send, Trash2, Undo2 } from 'lucide-react-native';
import { addComment, deleteExpense } from '@/data/api';
import { category, PAYMENT_ICON } from '@/data/categories';
import { useAppState, useExpense } from '@/data/hooks';
import { ago, dayLabel } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { NotFound } from '@/components/NotFound';
import { Panel, Screen } from '@/components/Screen';
import { ReceiptThumb, useReceiptUri } from '@/components/Receipt';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Avatar, Button, CommentBubble, IconButton, ListRow, Sheet, Text, TextField, Toast } from '@/ui';

const SPLIT_WORDS = { equal: 'Split equally', exact: 'Split by amounts', percent: 'Split by percent', shares: 'Split by shares',
  adjustment: 'Split with adjustments', itemized: 'Split by items', payment: 'Payment' };

// S20
const REPEAT_WORDS: Record<string, string> = { weekly: 'every week', fortnightly: 'every 2 weeks', monthly: 'every month', yearly: 'every year' };

export default function ExpenseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const s = useAppState();
  const data = useExpense(id);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [history, setHistory] = useState(false);
  const receipt = useReceiptUri(data?.expense.receiptPath);
  if (!data) return <NotFound what="expense" />;
  const { expense: e, group, comments, revisions } = data;
  const canSee = e.groupId ? s.members.some((m) => m.groupId === e.groupId && m.profileId === s.me) : e.shares.some((x) => x.profileId === s.me);
  if (!canSee) return <NotFound what="expense" />;
  const Icon = e.isPayment ? PAYMENT_ICON : category(e.categoryId).icon;
  const person = (pid: string) => (pid === s.me ? 'You' : s.profiles[pid]?.name ?? 'Someone');
  const creator = person(e.createdBy);

  const send = async () => {
    setError('');
    try { await addComment(e.id, comment); setComment(''); } catch (x) { setError((x as Error).message); }
  };

  return (
    <Screen back title=""
      right={!e.deletedAt ? <>
        <IconButton icon={Pencil} label="Edit expense" onPress={() => router.push({ pathname: '/expense/new', params: { edit: e.id } })} />
        <IconButton icon={Trash2} label="Delete expense" onPress={() => setConfirm(true)} />
      </> : undefined}>
      {e.deletedAt && (
        <Toast kind="undo" message={`Deleted by ${person(e.deletedBy ?? '')} ${ago(e.deletedAt)}`} onAction={() => deleteExpense(e.id, true)} />
      )}
      <View style={{ flexDirection: 'row', gap: space[4], alignItems: 'center' }}>
        <View style={{ width: 72, height: 72, borderRadius: radius.lg, backgroundColor: e.isPayment ? c.accentSoft : c.surface2, alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={36} color={e.isPayment ? c.accentText : c.text} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="lg" accessibilityRole="header">{e.description}</Text>
          <Text variant="xl" numeric>{formatMoney(e.cost, e.currency)}</Text>
        </View>
      </View>
      <Text variant="sm" tone="muted">
        {`${e.isRefund ? 'Refund · ' : ''}${dayLabel(e.date)} · ${group ? group.name : 'No group'} · added by ${creator}${e.updatedBy ? `, edited by ${person(e.updatedBy)}` : ''}`}
      </Text>
      {e.repeat !== 'never' && <Text variant="sm" tone="accent">{`Repeats ${REPEAT_WORDS[e.repeat]}${e.nextRepeatOn ? `, next on ${dayLabel(e.nextRepeatOn)}` : ''}`}</Text>}
      {e.receiptPath ? <Panel padded><View style={{ paddingVertical: space[2] }}><ReceiptThumb uri={receipt} /></View></Panel> : null}

      <Panel>
        <View style={{ paddingHorizontal: space[4], paddingTop: space[2] }}><Text variant="label" tone="muted">{SPLIT_WORDS[e.splitType]}</Text></View>
        {e.shares.map((x) => {
          const owed = e.isRefund ? x.paid : x.owed; const paid = e.isRefund ? x.owed : x.paid;
          return (
            <ListRow key={x.profileId} title={person(x.profileId)} leading={<Avatar name={s.profiles[x.profileId]?.name ?? '?'} uri={s.profiles[x.profileId]?.avatarUrl} size={40} />}
              subtitle={[paid ? `${e.isRefund ? 'got back' : 'paid'} ${formatMoney(paid, e.currency)}` : '', owed ? `${e.isPayment ? 'received' : 'share'} ${formatMoney(owed, e.currency)}` : ''].filter(Boolean).join(' · ')}
              trailing={<Text variant="label" tone={x.paid - x.owed > 0 ? 'owed' : x.paid - x.owed < 0 ? 'owe' : 'muted'} numeric>
                {x.paid === x.owed ? 'even' : `${x.paid > x.owed ? '+' : '-'}${formatMoney(x.paid - x.owed, e.currency)}`}</Text>} />
          );
        })}
        {e.items?.length ? e.items.map((it, i) => (
          <ListRow key={i} title={`${it.kind === 'item' ? '' : `${it.kind[0].toUpperCase()}${it.kind.slice(1)}: `}${it.name}`}
            subtitle={it.assignedTo.length ? it.assignedTo.map(person).join(', ') : 'everyone'}
            trailing={<Text variant="sm" numeric>{`${it.kind === 'discount' ? '-' : ''}${formatMoney(it.amount, e.currency)}`}</Text>} />
        )) : null}
      </Panel>
      {e.notes ? <Panel padded><Text variant="sm">{e.notes}</Text></Panel> : null}

      <View style={{ gap: space[3] }}>
        <Text variant="lg">Comments</Text>
        {comments.length === 0 && <Text variant="sm" tone="muted">No comments yet. Ask a question or add a detail.</Text>}
        <CommentBubble system body={`${creator} added this`} when={ago(e.createdAt)} />
        {comments.map((m) => (
          <CommentBubble key={m.id} mine={m.authorId === s.me} author={person(m.authorId ?? '')} body={m.body} when={ago(m.at)} />
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space[2] }}>
          <View style={{ flex: 1 }}><TextField label="Add a comment" value={comment} onChangeText={setComment} error={error || undefined} onSubmitEditing={send} maxLength={2000} /></View>
          <IconButton icon={Send} label="Send comment" variant="filled" onPress={send} disabled={!comment.trim()} />
        </View>
      </View>

      {revisions.length > 0 && <Button label={`Edit history (${revisions.length})`} variant="ghost" onPress={() => setHistory(true)} />}

      <Sheet visible={confirm} title="Delete this expense?" onClose={() => setConfirm(false)}>
        <Text tone="muted">Balances update for everyone. Anyone in it can restore it later from the activity feed.</Text>
        <Button label="Delete" variant="danger" full icon={<Trash2 size={18} color={c.danger} />} onPress={async () => { await deleteExpense(e.id); setConfirm(false); }} />
        <Button label="Keep it" variant="ghost" full onPress={() => setConfirm(false)} />
      </Sheet>
      <Sheet visible={history} title="Edit history" onClose={() => setHistory(false)}>
        {revisions.map((r) => (
          <ListRow key={r.id} title={`${person(r.by)} edited ${ago(r.at)}`}
            subtitle={`Before: ${r.snapshot.description}, ${formatMoney(r.snapshot.cost, r.snapshot.currency)}, ${dayLabel(r.snapshot.date)}`}
            leading={<Undo2 size={20} color={c.textMuted} />} />
        ))}
      </Sheet>
    </Screen>
  );
}
