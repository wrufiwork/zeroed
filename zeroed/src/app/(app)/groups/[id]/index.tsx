import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { BarChart3, Calculator, Download, HandCoins, Plus, Scale, Settings, UserPlus } from 'lucide-react-native';
import { useAppState, useGroup } from '@/data/hooks';
import { shareInvite } from '@/lib/invite';
import { formatMoney } from '@/lib/money';
import { ExpenseList } from '@/components/ExpenseList';
import { Panel, Screen } from '@/components/Screen';
import { NotFound } from '@/components/NotFound';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Avatar, Button, EmptyState, IconButton, Text, Toast } from '@/ui';

// S08
export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const s = useAppState();
  const data = useGroup(id);
  const [copied, setCopied] = useState(false);
  if (!data || !data.isMember || data.group.deletedAt) return <NotFound what="group" />;
  const { group, members, expenses, mine } = data;
  const go = (path: string) => router.push(`/groups/${group.id}/${path}`);
  const invite = async () => { if ((await shareInvite(group)) === 'copied') setCopied(true); };

  return (
    <Screen back title="" wide
      right={<>
        <IconButton icon={UserPlus} label="Invite with a link" onPress={invite} />
        <IconButton icon={Settings} label="Group settings" onPress={() => go('settings')} />
      </>}
      footer={<Button label="Add an expense" variant="primary" size="lg" full icon={<Plus size={20} color={c.onAccent} strokeWidth={2.5} />}
        onPress={() => router.push({ pathname: '/expense/new', params: { group: group.id } })} />}>
      {copied && <Toast kind="success" message="Invite link copied. Send it to anyone you want in this group." />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[4] }}>
        <Avatar name={group.name} group={group.type} size={88} />
        <View style={{ flex: 1, gap: space[1] }}>
          <Text variant="xl" accessibilityRole="header" numberOfLines={2}>{group.name}</Text>
          <Text variant="sm" tone="muted" numberOfLines={1}>{members.map((m) => (m.id === s.me ? 'You' : m.name.split(' ')[0])).join(', ')}</Text>
        </View>
      </View>

      {/* The one thing to see first: where you stand. Green when you are owed, orange when you owe. */}
      {(() => {
        const top = mine[0];
        const bg = !top ? c.surface : top.amount > 0 ? c.owedSoft : c.oweSoft;
        const mineTransfers = data.transfers.filter((t) => t.from === s.me || t.to === s.me).slice(0, 4);
        return (
          <View style={{ backgroundColor: bg, borderRadius: radius.xl, padding: space[5], gap: space[3] }}>
            {!top ? (
              <Text variant="lg">You are all square in this group.</Text>
            ) : (
              <View style={{ gap: space[1] }}>
                {/* One sentence for screen readers, shown as a small line and a big amount. */}
                <Text variant="label" tone={top.amount > 0 ? 'owed' : 'owe'} accessibilityRole="header">
                  {top.amount > 0 ? 'You are owed' : 'You owe'}{'\n'}
                  <Text variant="display" tone={top.amount > 0 ? 'owed' : 'owe'} numeric>{formatMoney(top.amount, top.currency)}</Text>
                </Text>
                {mine.slice(1).map((b) => (
                  <Text key={b.currency} variant="sm" tone={b.amount > 0 ? 'owed' : 'owe'}>
                    {b.amount > 0 ? `and are owed ${formatMoney(b.amount, b.currency)}` : `and owe ${formatMoney(b.amount, b.currency)}`}
                  </Text>
                ))}
              </View>
            )}
            {mineTransfers.length ? (
              <View style={{ gap: space[2] }}>
                {mineTransfers.map((t, i) => {
                  const other = t.from === s.me ? t.to : t.from;
                  return (
                    <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                      <Avatar name={s.profiles[other]?.name ?? '?'} uri={s.profiles[other]?.avatarUrl} size={24} />
                      <Text variant="sm" style={{ flex: 1 }}>
                        {t.from === s.me ? `You pay ${s.profiles[t.to]?.name.split(' ')[0]}` : `${s.profiles[t.from]?.name.split(' ')[0]} pays you`}
                      </Text>
                      <Text variant="sm" weight="700" numeric>{formatMoney(t.amount, t.currency)}</Text>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>
        );
      })()}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space[2] }}>
        <Button label="Settle up" variant="ink" icon={<HandCoins size={18} color={c.onInk} />} onPress={() => router.push({ pathname: '/settle', params: { group: group.id } })} />
        <Button label="Invite" variant="secondary" icon={<UserPlus size={18} color={c.text} />} onPress={invite} />
        <Button label="Balances" variant="secondary" icon={<Scale size={18} color={c.text} />} onPress={() => go('balances')} />
        <Button label="Totals" variant="secondary" icon={<Calculator size={18} color={c.text} />} onPress={() => go('totals')} />
        <Button label="Charts" variant="secondary" icon={<BarChart3 size={18} color={c.text} />} onPress={() => go('charts')} />
        <Button label="Export" variant="secondary" icon={<Download size={18} color={c.text} />} onPress={() => router.push({ pathname: '/export', params: { group: group.id } })} />
      </ScrollView>

      {expenses.length === 0 ? (
        <Panel>
          <EmptyState title="Nothing added yet" body="Add the first expense. zeroed works out who owes who as you go."
            action={{ label: 'Add an expense', onPress: () => router.push({ pathname: '/expense/new', params: { group: group.id } }) }} />
        </Panel>
      ) : (
        <ExpenseList expenses={expenses} me={s.me!} profiles={s.profiles} />
      )}
    </Screen>
  );
}
