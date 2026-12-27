import { useEffect, useMemo, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { Platform, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowDownUp, Banknote, Building2, Copy, ExternalLink, Smartphone, MoreHorizontal } from 'lucide-react-native';
import { saveExpense } from '@/data/api';
import { useAppState, useGroup, usePeople } from '@/data/hooks';
import { day, uid } from '@/data/ids';
import type { ID, PaymentMethod } from '@/data/types';
import { currency as cur, formatMoney, parseAmount } from '@/lib/money';
import { payLinks } from '@/lib/payLinks';
import { convert, loadRates, rateLabel, RATES_CREDIT } from '@/lib/rates';
import type { Rates } from '@/data/store';
import { CurrencySheet } from '@/components/Pickers';
import { useTheme } from '@/theme/ThemeProvider';
import { Panel, Screen } from '@/components/Screen';
import { space } from '@/theme/tokens';
import { AmountInput, Avatar, Button, EmptyState, IconButton, ListRow, Money, Segmented, Text, TextField } from '@/ui';

type Debt = { other: ID; currency: string; amount: number }; // + they owe me

// S21 choose who, S22 record the payment. zeroed never moves money (fixes.md #4):
// you pay however you like, then record it here.
export default function Settle() {
  const params = useLocalSearchParams<{ group?: string; with?: string; friend?: string }>();
  const s = useAppState();
  const me = s.me!;
  const group = useGroup(params.group);
  const people = usePeople();

  const debts: Debt[] = useMemo(() => {
    if (group) {
      return group.transfers.filter((t) => t.from === me || t.to === me)
        .map((t) => ({ other: t.from === me ? t.to : t.from, currency: t.currency, amount: t.from === me ? -t.amount : t.amount }));
    }
    return people.flatMap((p) => p.balances.map((b) => ({ other: p.person.id, currency: b.currency, amount: b.amount })))
      .filter((d) => !params.friend || d.other === params.friend);
  }, [group, people, me, params.friend]);

  const preset = params.with ?? params.friend;
  const [pick, setPick] = useState<Debt | null>(() => (preset ? debts.find((d) => d.other === preset) ?? { other: preset, currency: group?.group.defaultCurrency ?? s.profiles[me].defaultCurrency, amount: 0 } : null));

  if (!pick) {
    return (
      <Screen back="close" title="Settle up">
        <Text tone="muted">{group ? `In ${group.group.name}` : 'Across all your groups and friends'}</Text>
        {debts.length === 0 ? (
          <Panel><EmptyState title="Nothing to settle" body="You are even with everyone here." /></Panel>
        ) : (
          <Panel>
            {debts.map((d) => (
              <ListRow key={`${d.other}-${d.currency}`} title={s.profiles[d.other]?.name ?? '?'} leading={<Avatar name={s.profiles[d.other]?.name ?? '?'} uri={s.profiles[d.other]?.avatarUrl} size={40} />}
                trailing={<Money amount={d.amount} code={d.currency} caption={d.amount > 0 ? 'owes you' : 'you owe'} />}
                onPress={() => setPick(d)} chevron />
            ))}
          </Panel>
        )}
        <Text variant="xs" tone="muted">Record a payment someone already made: cash, a bank transfer, or any payment app. zeroed never holds your money.</Text>
      </Screen>
    );
  }
  return <RecordPayment debt={pick} groupId={params.group ?? null} me={me} onBack={preset ? undefined : () => setPick(null)} />;
}

/** Web: a new tab, so this form (still to be saved) stays open. Phones: the payment app itself. */
function openPayLink(url: string) {
  if (Platform.OS === 'web') window.open(url, '_blank', 'noopener,noreferrer');
  else Linking.openURL(url);
}

const METHODS: { value: PaymentMethod; label: string; icon: typeof Banknote }[] = [
  { value: 'cash', label: 'Cash', icon: Banknote }, { value: 'bank', label: 'Bank', icon: Building2 },
  { value: 'app', label: 'App', icon: Smartphone }, { value: 'other', label: 'Other', icon: MoreHorizontal },
];

function RecordPayment({ debt, groupId, me, onBack }: { debt: Debt; groupId: ID | null; me: ID; onBack?: () => void }) {
  const { c } = useTheme();
  const s = useAppState();
  const [iPay, setIPay] = useState(debt.amount <= 0);
  const target = debt.currency; // what the balance is in, and what gets recorded
  const [code, setCode] = useState(target); // what was actually paid in
  const [amount, setAmount] = useState(debt.amount ? String(Math.abs(debt.amount) / 10 ** cur(debt.currency).decimals) : '');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState(false);
  const [rates, setRates] = useState<Rates | null>(null);
  const [copied, setCopied] = useState(false);
  const [clientId] = useState(uid);
  useEffect(() => { if (code !== target) loadRates().then(setRates); }, [code, target]);
  const from = iPay ? me : debt.other;
  const to = iPay ? debt.other : me;
  const name = (id: ID) => (id === me ? 'You' : s.profiles[id]?.name.split(' ')[0] ?? '?');
  const typed = parseAmount(amount, code) ?? 0;
  // Paid in another currency: record it in the balance's currency at today's rate (fixes.md #3).
  const converted = code === target ? typed : rates ? convert(typed, code, target, rates) : null;
  const cost = converted ?? 0;
  const links = iPay ? payLinks(s.profiles[to]?.payHandles, typed, code, `zeroed: ${s.groups[groupId ?? '']?.name ?? 'settle up'}`) : [];
  const other = iPay ? s.profiles[to]?.payHandles?.other : undefined;

  const save = async () => {
    setError('');
    if (typed <= 0) { setError('Enter how much was paid'); return; }
    if (code !== target && !converted) { setError(`No exchange rate right now. Record it in ${target} instead.`); return; }
    setBusy(true);
    const fx = code !== target && rates ? ` (paid ${formatMoney(typed, code)}, ${rateLabel(code, target, rates)})` : '';
    try {
      await saveExpense({ clientId, groupId, description: (note.trim() || `${METHODS.find((m) => m.value === method)!.label} payment`) + fx, cost, currency: target,
        categoryId: 1, date: day(0), splitType: 'payment', paymentMethod: method,
        shares: [{ profileId: from, paid: cost, owed: 0 }, { profileId: to, paid: 0, owed: cost }] });
      // Opened from a link or after a refresh there is nothing to go back to: go to where the balance lives.
      if (router.canGoBack()) router.back(); else router.replace(groupId ? `/groups/${groupId}` : `/friends/${to === me ? from : to}`);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  return (
    <Screen back="close" onBack={onBack} title="Record a payment"
      footer={<View style={{ gap: space[2] }}>
        {error ? <Text variant="sm" tone="danger">{error}</Text> : null}
        <Button label="Save payment" variant="primary" size="lg" full loading={busy} onPress={save} />
      </View>}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[4], paddingVertical: space[4] }}>
        <View style={{ alignItems: 'center', gap: space[1] }}><Avatar name={s.profiles[from]?.name ?? '?'} uri={s.profiles[from]?.avatarUrl} size={56} /><Text variant="label">{name(from)}</Text></View>
        <IconButton icon={ArrowDownUp} label="Swap who paid" variant="filled" onPress={() => setIPay((x) => !x)} />
        <View style={{ alignItems: 'center', gap: space[1] }}><Avatar name={s.profiles[to]?.name ?? '?'} uri={s.profiles[to]?.avatarUrl} size={56} /><Text variant="label">{name(to)}</Text></View>
      </View>
      <Text align="center" tone="muted">{`${name(from)} paid ${name(to) === 'You' ? 'you' : name(to)}`}</Text>
      <AmountInput value={amount} onChangeText={setAmount} code={code} onCurrencyPress={() => setPick(true)} />
      {code !== target && (
        <Text variant="sm" tone={converted === null && typed > 0 ? 'danger' : 'muted'} align="center" accessibilityLiveRegion="polite">
          {!rates ? "Getting today's rate..." : converted === null ? `No rate for ${code}` : `Counts as ${formatMoney(cost, target)} · ${rateLabel(code, target, rates)} · ${RATES_CREDIT}`}
        </Text>
      )}
      {debt.amount !== 0 && Math.abs(debt.amount) !== cost && cost > 0 && (
        <Text variant="sm" tone="muted" align="center">{`The full balance is ${formatMoney(debt.amount, debt.currency)}. A part payment is fine.`}</Text>
      )}
      {(links.length > 0 || other) && (
        <View style={{ gap: space[2] }}>
          <Text variant="label" tone="muted">{`Pay ${name(to)} with`}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {links.map((l) => (
              <Button key={l.app} label={l.app} variant="ink" size="sm" icon={<ExternalLink size={16} color={c.onInk} />}
                onPress={() => { setMethod('app'); openPayLink(l.url); }} />
            ))}
          </View>
          {links.filter((l) => l.note).map((l) => <Text key={l.app} variant="xs" tone="muted">{l.note}</Text>)}
          {other ? (
            <ListRow title={other} subtitle={copied ? 'Copied' : 'Tap to copy'} leading={<Copy size={20} color={c.text} />}
              onPress={async () => { await Clipboard.setStringAsync(other); setCopied(true); }} />
          ) : null}
          <Text variant="xs" tone="muted">Your app opens with the amount filled in. Come back here and save the payment once it has gone through.</Text>
        </View>
      )}
      <View style={{ gap: space[2] }}>
        <Text variant="label" tone="muted">How</Text>
        <Segmented value={method} onChange={setMethod} options={METHODS.map((m) => ({ value: m.value, label: m.label }))} />
      </View>
      <TextField label="Note (optional)" value={note} onChangeText={setNote} placeholder="JazzCash, bank transfer, cash at dinner..." maxLength={120} />
      <Text variant="xs" tone="muted">This only records the payment. zeroed never holds or moves money.</Text>
      <CurrencySheet visible={pick} value={code} onClose={() => setPick(false)} onPick={(x) => { setCode(x); setPick(false); }} />
    </Screen>
  );
}
