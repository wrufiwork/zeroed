import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowRight, Sigma } from 'lucide-react-native';
import { useAppState, useGroup } from '@/data/hooks';
import { formatMoney } from '@/lib/money';
import { MathSheet } from '@/components/MathSheet';
import { NotFound } from '@/components/NotFound';
import { Panel, Screen } from '@/components/Screen';
import { useTheme } from '@/theme/ThemeProvider';
import { Avatar, Button, EmptyState, ListRow, Money, SectionHeader, Text } from '@/ui';

// S10 with "show the math"
export default function Balances() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const s = useAppState();
  const data = useGroup(id);
  const [math, setMath] = useState<{ other: string; currency: string } | null>(null);
  if (!data || !data.isMember) return <NotFound what="group" />;
  const { group, members, nets, transfers, expenses } = data;
  const first = (pid: string) => (pid === s.me ? 'You' : s.profiles[pid]?.name.split(' ')[0] ?? '?');

  return (
    <Screen back title={`Balances · ${group.name}`}>
      {transfers.length === 0 ? (
        <Panel><EmptyState title="Everyone is even" body="Nobody owes anybody in this group right now." /></Panel>
      ) : (
        <Panel>
          <SectionHeader title={group.simplifyDebts ? 'Fewest payments to settle' : 'Who owes whom'} />
          {transfers.map((t, i) => (
            <ListRow key={i}
              title={`${first(t.from)} ${t.from === s.me ? 'pay' : 'pays'} ${t.to === s.me ? 'you' : first(t.to)}`}
              leading={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                <Avatar name={s.profiles[t.from]?.name ?? '?'} uri={s.profiles[t.from]?.avatarUrl} size={32} /><ArrowRight size={14} color={c.textFaint} /><Avatar name={s.profiles[t.to]?.name ?? '?'} uri={s.profiles[t.to]?.avatarUrl} size={32} />
              </View>}
              trailing={<Text variant="label" tone={t.from === s.me ? 'owe' : t.to === s.me ? 'owed' : 'default'} numeric>{formatMoney(t.amount, t.currency)}</Text>}
              onPress={t.from === s.me || t.to === s.me ? () => router.push({ pathname: '/settle', params: { group: group.id, with: t.from === s.me ? t.to : t.from } }) : undefined} />
          ))}
        </Panel>
      )}

      <Panel>
        <SectionHeader title="Each person" />
        {members.map((m) => {
          const list = [...nets.entries()].map(([currency, n]) => ({ currency, amount: n.get(m.id) ?? 0 })).filter((x) => x.amount !== 0);
          return (
            <ListRow key={m.id} title={m.id === s.me ? `${m.name} (you)` : m.name} leading={<Avatar name={m.name} uri={m.avatarUrl} size={40} invited={m.status === 'invited'} />}
              subtitle={list.length > 1 ? list.slice(1).map((b) => `${b.amount > 0 ? '+' : '-'}${formatMoney(b.amount, b.currency)}`).join(', ') : undefined}
              trailing={<Money amount={list[0]?.amount ?? 0} code={list[0]?.currency ?? group.defaultCurrency}
                caption={!list[0] ? undefined : list[0].amount > 0 ? 'gets back' : 'owes'} />}
              onPress={m.id !== s.me ? () => setMath({ other: m.id, currency: list[0]?.currency ?? group.defaultCurrency }) : undefined}
              label={m.id !== s.me ? `${m.name}. Show how your balance with them adds up` : undefined} />
          );
        })}
      </Panel>
      <Button label="How is this worked out?" variant="ghost" icon={<Sigma size={18} color={c.text} />}
        onPress={() => setMath(members.find((m) => m.id !== s.me) ? { other: members.find((m) => m.id !== s.me)!.id, currency: group.defaultCurrency } : null)} />
      <Text variant="xs" tone="muted">Tap anyone to see every expense between you two and the running total.</Text>

      {math && (
        <MathSheet visible onClose={() => setMath(null)} me={s.me!} other={math.other} expenses={expenses} currency={math.currency}
          profiles={s.profiles} simplified={group.simplifyDebts} />
      )}
    </Screen>
  );
}
