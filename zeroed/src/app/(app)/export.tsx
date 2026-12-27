import { useMemo, useState } from 'react';
import { Platform, Share } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { FileSpreadsheet } from 'lucide-react-native';
import { category } from '@/data/categories';
import { useAppState } from '@/data/hooks';
import { currency } from '@/lib/money';
import { Panel, Screen } from '@/components/Screen';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, ListRow, Text } from '@/ui';
import { asc } from '@/lib/order';

/** Signed plain number for spreadsheets: -1234.50 */
const plain = (minor: number, code: string) => (minor / 10 ** currency(code).decimals).toFixed(currency(code).decimals);
const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;

// S26. The CSV is built on the device from data it already has; nothing is uploaded.
export default function Export() {
  const { group } = useLocalSearchParams<{ group?: string }>();
  const { c } = useTheme();
  const s = useAppState();
  const [done, setDone] = useState('');
  const rows = useMemo(() => Object.values(s.expenses)
    .filter((e) => !e.deletedAt && (group ? e.groupId === group : e.shares.some((x) => x.profileId === s.me)))
    .sort((a, b) => asc(a.date, b.date)), [s, group]);
  const people = useMemo(() => [...new Set(rows.flatMap((e) => e.shares.map((x) => x.profileId)))], [rows]);
  const title = group ? s.groups[group]?.name ?? 'group' : 'everything';

  const csv = () => {
    const head = ['Date', 'Description', 'Category', 'Group', 'Currency', 'Cost', ...people.map((p) => s.profiles[p]?.name ?? p)];
    const lines = rows.map((e) => [e.date, e.description, e.isPayment ? 'Payment' : category(e.categoryId).name, e.groupId ? s.groups[e.groupId]?.name ?? '' : '',
      e.currency, plain(e.cost, e.currency),
      ...people.map((p) => { const x = e.shares.find((y) => y.profileId === p); return x ? plain(x.paid - x.owed, e.currency) : ''; })]);
    return [head, ...lines].map((r) => r.map(cell).join(',')).join('\n');
  };

  const run = async () => {
    const text = csv();
    const file = `zeroed-${title.replace(/\W+/g, '-').toLowerCase()}.csv`;
    if (Platform.OS === 'web') {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
      const a = document.createElement('a'); a.href = url; a.download = file; a.click(); URL.revokeObjectURL(url);
    } else {
      await Share.share({ message: text, title: file });
    }
    setDone(`Saved ${rows.length} rows as ${file}`);
  };

  return (
    <Screen back title={`Export ${title}`} footer={<Button label="Download spreadsheet" variant="primary" size="lg" full onPress={run} disabled={!rows.length} />}>
      <Panel>
        <ListRow title={`${rows.length} expenses and payments`} subtitle={`One row each, one column per person (${people.length})`}
          leading={<FileSpreadsheet size={24} color={c.text} />} />
      </Panel>
      <Text variant="sm" tone="muted">Each person&apos;s column is what that expense did to their balance: plus means they paid more than their share.</Text>
      {done ? <Text variant="label" tone="success" accessibilityLiveRegion="polite">{done}</Text> : null}
    </Screen>
  );
}
