import { useMemo, useState } from 'react';
import { deleteExpense, deleteGroup } from '@/data/api';
import { useAppState } from '@/data/hooks';
import { ago } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { Panel, Screen } from '@/components/Screen';
import { Avatar, Button, EmptyState, ListRow, SectionHeader } from '@/ui';
import { desc } from '@/lib/order';

// S27
export default function Deleted() {
  const s = useAppState();
  const [limit, setLimit] = useState(30);
  const myGroups = useMemo(() => new Set(s.members.filter((m) => m.profileId === s.me).map((m) => m.groupId)), [s]);
  const expenses = Object.values(s.expenses).filter((e) => e.deletedAt && (e.groupId ? myGroups.has(e.groupId) : e.shares.some((x) => x.profileId === s.me)))
    .sort((a, b) => desc(a.deletedAt!, b.deletedAt!));
  const groups = Object.values(s.groups).filter((g) => g.deletedAt && myGroups.has(g.id));
  const who = (id?: string) => (id === s.me ? 'you' : s.profiles[id ?? '']?.name.split(' ')[0] ?? 'someone');
  return (
    <Screen back title="Deleted items">
      {!expenses.length && !groups.length && <Panel><EmptyState title="Nothing deleted" body="Anything you or your friends delete can be brought back from here." /></Panel>}
      {groups.length > 0 && (
        <Panel>
          <SectionHeader title="Groups" />
          {groups.map((g) => (
            <ListRow key={g.id} title={g.name} subtitle={`Deleted ${ago(g.deletedAt!)}`} leading={<Avatar name={g.name} group={g.type} size={40} />}
              trailing={<Button label="Restore" size="sm" variant="secondary" onPress={() => deleteGroup(g.id, true)} />} />
          ))}
        </Panel>
      )}
      {expenses.length > 0 && (
        <Panel>
          <SectionHeader title="Expenses" />
          {expenses.slice(0, limit).map((e) => (
            <ListRow key={e.id} title={e.description} subtitle={`${formatMoney(e.cost, e.currency)} · deleted by ${who(e.deletedBy)} ${ago(e.deletedAt!)}`}
              trailing={<Button label="Restore" size="sm" variant="secondary" onPress={() => deleteExpense(e.id, true)} />} />
          ))}
        </Panel>
      )}
      {expenses.length > limit ? <Button label={`Show more (${expenses.length - limit} more)`} variant="secondary" full onPress={() => setLimit((n) => n + 50)} /> : null}
    </Screen>
  );
}
