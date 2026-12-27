import { useLocalSearchParams } from 'expo-router';
import { useGroup } from '@/data/hooks';
import { ChartsView } from '@/components/ChartsView';
import { NotFound } from '@/components/NotFound';

// S12: a group's charts.
export default function GroupCharts() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useGroup(id);
  if (!data || !data.isMember) return <NotFound what="group" />;
  return <ChartsView title={`Charts · ${data.group.name}`} label="Group spending" expenses={data.expenses} members={data.members} code={data.group.defaultCurrency} />;
}
