import { useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { File as FsFile } from 'expo-file-system';
import { CircleCheck, FileSpreadsheet, TriangleAlert } from 'lucide-react-native';
import { createGroup, importExpenses, type ExpenseInput } from '@/data/api';
import { useMe } from '@/data/hooks';
import { uid } from '@/data/ids';
import { getState } from '@/data/store';
import { formatMoney } from '@/lib/money';
import { guessCategory } from '@/lib/guessCategory';
import { balancesOf, categoryFor, parseSplitwise, sharesFor, type SwFile } from '@/lib/splitwise';
import { Panel, Screen } from '@/components/Screen';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Avatar, Button, ListRow, SectionHeader, Text, TextField } from '@/ui';

// Bring a Splitwise group across: Splitwise > the group > Settings > Export as spreadsheet, then pick that file here.
type Done = { groupId: string; count: number; match: boolean; balances: { name: string; amount: number; currency: string }[] };

export default function Import() {
  const { c } = useTheme();
  const me = useMe();
  const [file, setFile] = useState<SwFile | null>(null);
  const [fileName, setFileName] = useState('');
  const [mine, setMine] = useState(0);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState<Done | null>(null);

  const summary = useMemo(() => {
    if (!file) return null;
    const pays = file.rows.filter((r) => r.isPayment).length;
    const dates = file.rows.map((r) => r.date).sort();
    const counts = new Map<string, number>();
    file.rows.forEach((r) => counts.set(r.currency, (counts.get(r.currency) ?? 0) + 1));
    const main = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'PKR';
    return { pays, spends: file.rows.length - pays, from: dates[0], to: dates[dates.length - 1], main, balances: balancesOf(file) };
  }, [file]);

  if (!me) return null;

  const pick = async () => {
    setError('');
    const res = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel', '*/*'], copyToCacheDirectory: true });
    if (res.canceled) return;
    const a = res.assets[0];
    try {
      const text = Platform.OS === 'web' && a.file ? await a.file.text() : await new FsFile(a.uri).text();
      const f = parseSplitwise(text);
      if (!f.rows.length) throw new Error('That file has no expenses in it.');
      setFile(f);
      setFileName(a.name);
      // Guess which column is you: same name, else same first name.
      const lower = me.name.trim().toLowerCase();
      const first = lower.split(' ')[0];
      const guess = f.people.findIndex((p) => p.trim().toLowerCase() === lower);
      setMine(guess >= 0 ? guess : Math.max(0, f.people.findIndex((p) => p.trim().toLowerCase().split(' ')[0] === first)));
      setName('From Splitwise');
    } catch (e) { setFile(null); setError((e as Error).message); }
  };

  const run = async () => {
    if (!file || !summary) return;
    setBusy(true); setError(''); setProgress(0);
    try {
      const others = file.people.map((p, i) => ({ p: p.trim(), i })).filter((x) => x.i !== mine);
      const g = await createGroup({ name: name.trim() || 'From Splitwise', type: 'other', currency: summary.main, people: others.map((x) => ({ name: x.p })) });
      // Match each column to the person just made for it (by name, each used once).
      const s = getState();
      const pool = s.members.filter((m) => m.groupId === g && m.profileId !== s.me).map((m) => s.profiles[m.profileId]).filter(Boolean);
      const ids: string[] = file.people.map((p, i) => {
        if (i === mine) return s.me!;
        const k = pool.findIndex((x) => x.name.trim().toLowerCase() === p.trim().toLowerCase());
        return k >= 0 ? pool.splice(k, 1)[0].id : '';
      });
      if (ids.some((x) => !x)) throw new Error('Could not set up everyone in the new group. Try again.');
      const items: ExpenseInput[] = file.rows.map((r) => {
        const { cost, shares } = sharesFor(r);
        return {
          clientId: uid(), groupId: g, description: r.description.slice(0, 120), notes: r.isPayment ? undefined : `Imported from Splitwise (${r.category || 'General'})`,
          cost, currency: r.currency, categoryId: r.isPayment ? 1 : categoryFor(r.category) !== 1 ? categoryFor(r.category) : guessCategory(r.description) ?? 1, date: r.date,
          splitType: r.isPayment ? 'payment' : 'exact', shares: shares.map((x) => ({ profileId: ids[x.person], paid: x.paid, owed: x.owed })),
        };
      });
      await importExpenses(g, items, setProgress);
      // Check the result against the file: every person's balance, in every currency.
      const after = getState();
      const sums = new Map<string, number>();
      Object.values(after.expenses).filter((e) => e.groupId === g && !e.deletedAt)
        .forEach((e) => e.shares.forEach((x) => sums.set(`${e.currency}|${x.profileId}`, (sums.get(`${e.currency}|${x.profileId}`) ?? 0) + x.paid - x.owed)));
      const expected = file.totals && Object.keys(file.totals).length ? file.totals : summary.balances;
      const balances = Object.entries(expected).flatMap(([cur, arr]) => arr.map((amount, i) => ({ name: i === mine ? 'You' : file.people[i], amount, currency: cur })));
      const match = Object.entries(expected).every(([cur, arr]) => arr.every((amount, i) => (sums.get(`${cur}|${ids[i]}`) ?? 0) === amount));
      setDone({ groupId: g, count: items.length, match, balances });
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  if (done) {
    return (
      <Screen back title="Import finished" footer={<Button label="Open the group" variant="primary" size="lg" full onPress={() => router.replace(`/groups/${done.groupId}`)} />}>
        <View style={{ alignItems: 'center', gap: space[3], paddingTop: space[6] }} accessibilityLiveRegion="polite">
          {done.match ? <CircleCheck size={48} color={c.success} /> : <TriangleAlert size={48} color={c.warning} />}
          <Text variant="lg" align="center">{`${done.count} expenses and payments imported`}</Text>
          <Text tone="muted" align="center">{done.match ? 'Every balance matches your Splitwise file exactly.' : 'Some balances differ from the file. Check the group before relying on it.'}</Text>
        </View>
        <Panel>
          <SectionHeader title="Balances now" />
          {done.balances.map((b) => (
            <ListRow key={`${b.currency}${b.name}`} title={b.name} leading={<Avatar name={b.name} size={40} />}
              trailing={<Text variant="label" numeric tone={b.amount > 0 ? 'owed' : b.amount < 0 ? 'owe' : 'muted'}>
                {b.amount === 0 ? 'Settled' : `${b.amount > 0 ? 'Is owed' : 'Owes'} ${formatMoney(Math.abs(b.amount), b.currency)}`}</Text>} />
          ))}
        </Panel>
        <Text variant="xs" tone="muted">The others are in the group by name. Send them the invite link from the group, and each can claim their own name when they join.</Text>
      </Screen>
    );
  }

  return (
    <Screen back title="Import from Splitwise" footer={file ? (
      <View style={{ gap: space[2] }}>
        {error ? <Text variant="sm" tone="danger">{error}</Text> : null}
        <Button label={busy ? `Importing ${progress} of ${file.rows.length}` : `Import ${file.rows.length} expenses`} variant="primary" size="lg" full loading={busy} onPress={run} />
      </View>
    ) : undefined}>
      {!file ? (
        <>
          <Text tone="muted">Move a whole Splitwise group across, with every expense, payment and balance.</Text>
          <Panel padded>
            <View style={{ paddingVertical: space[3], gap: space[3] }}>
              <Text variant="label">1. In Splitwise, open the group, then Settings, then Export as spreadsheet.</Text>
              <Text variant="label">2. Save the file it gives you (a .csv file).</Text>
              <Text variant="label">3. Pick that file here.</Text>
            </View>
          </Panel>
          {error ? <Text variant="sm" tone="danger" accessibilityLiveRegion="polite">{error}</Text> : null}
          <Button label="Choose the Splitwise file" variant="primary" size="lg" full icon={<FileSpreadsheet size={20} color={c.onAccent} />} onPress={pick} />
          <Text variant="xs" tone="faint">The file is read on this device and only the expenses are saved, into a new group.</Text>
        </>
      ) : summary ? (
        <>
          <Panel padded>
            <View style={{ paddingVertical: space[3], gap: space[1] }}>
              <Text variant="label">{fileName}</Text>
              <Text variant="sm" tone="muted">{`${summary.spends} expenses and ${summary.pays} payments, ${summary.from} to ${summary.to}`}</Text>
              {file.skipped.length ? <Text variant="sm" tone="danger">{`${file.skipped.length} lines could not be read and will be left out (line ${file.skipped.map((x) => x.line).slice(0, 5).join(', ')}).`}</Text> : null}
            </View>
          </Panel>
          <Panel>
            <SectionHeader title="Which one is you?" />
            {file.people.map((p, i) => (
              <ListRow key={`${p}${i}`} title={p} subtitle={i === mine ? 'This is you' : undefined} leading={<Avatar name={p} size={40} />} onPress={() => setMine(i)}
                trailing={<View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: i === mine ? c.accent : c.borderInput, alignItems: 'center', justifyContent: 'center' }}>
                  {i === mine ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.accent }} /> : null}</View>}
              />
            ))}
          </Panel>
          <Panel padded>
            <View style={{ paddingVertical: space[3], gap: space[3] }}>
              <TextField label="Name of the new group" value={name} onChangeText={setName} maxLength={80} />
            </View>
          </Panel>
          <Panel>
            <SectionHeader title="Balances after the import" />
            {Object.entries(summary.balances).flatMap(([cur, arr]) => arr.map((amount, i) => (
              <ListRow key={`${cur}${i}`} title={i === mine ? `${file.people[i]} (you)` : file.people[i]}
                trailing={<Text variant="label" numeric tone={amount > 0 ? 'owed' : amount < 0 ? 'owe' : 'muted'}>
                  {amount === 0 ? 'Settled' : `${amount > 0 ? 'Is owed' : 'Owes'} ${formatMoney(Math.abs(amount), cur)}`}</Text>} />
            )))}
          </Panel>
          <Text variant="xs" tone="muted">Splitwise&apos;s file lists what each person came out ahead or behind on every line, not who paid. zeroed keeps every amount and every balance exactly, and works out who paid from that.</Text>
          <Button label="Choose a different file" variant="ghost" full onPress={() => { setFile(null); setError(''); }} />
        </>
      ) : null}
    </Screen>
  );
}
