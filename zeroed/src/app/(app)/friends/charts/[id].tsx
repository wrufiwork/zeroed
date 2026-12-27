import { useLocalSearchParams } from 'expo-router';
import { useAppState, useFriend, useMe } from '@/data/hooks';
import { ChartsView } from '@/components/ChartsView';
import { NotFound } from '@/components/NotFound';

// Charts for everything you share with one friend, in groups or just between you.
export default function FriendCharts() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useAppState();
  const me = useMe();
  const data = useFriend(id);
  if (!data || !me || id === s.me) return <NotFound what="person" />;
  // The currency most of your shared expenses use.
  const counts = new Map<string, number>();
  data.expenses.forEach((e) => counts.set(e.currency, (counts.get(e.currency) ?? 0) + 1));
  const code = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? me.defaultCurrency;
  return <ChartsView title={`Charts · you and ${data.person.name.split(' ')[0]}`} label="Shared spending"
    expenses={data.expenses} members={[me, data.person]} code={code} />;
}
