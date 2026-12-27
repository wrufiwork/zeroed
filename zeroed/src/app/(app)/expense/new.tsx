import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowRightLeft, CalendarDays, ChevronRight, Divide, Plus, Repeat as RepeatIcon, Trash2, Undo2, Users } from 'lucide-react-native';
import { saveExpense, uploadReceipt } from '@/data/api';
import { category, tintOf } from '@/data/categories';
import { useAppState, useGroups, usePeople } from '@/data/hooks';
import { day, uid } from '@/data/ids';
import { computeOwed, makeShares, validateShares, type SplitInput } from '@/data/math';
import type { ID, Item, Repeat } from '@/data/types';
import { dayLabel } from '@/lib/dates';
import { currency as cur, formatMoney, parseAmount } from '@/lib/money';
import { convert, loadRates, rateLabel, RATES_CREDIT } from '@/lib/rates';
import type { Rates } from '@/data/store';
import { CategorySheet, CurrencySheet } from '@/components/Pickers';
import { pickReceipt, ReceiptField, useReceiptUri, type PickedReceipt } from '@/components/Receipt';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { guessCategory } from '@/lib/guessCategory';
import { Pressable } from '@/ui/Pressable';
import {
  AmountInput, Avatar, Button, Chip, ChoiceCard, IconButton, ListRow, Segmented, Sheet, SplitEditor, Text, TextField, Toggle,
  type SplitMode,
} from '@/ui';

const REPEATS: { value: Repeat; label: string; hint: string }[] = [
  { value: 'never', label: 'Does not repeat', hint: 'Just this once' },
  { value: 'weekly', label: 'Every week', hint: 'Like a weekly grocery run' },
  { value: 'fortnightly', label: 'Every 2 weeks', hint: 'Like a cleaner every other week' },
  { value: 'monthly', label: 'Every month', hint: 'Rent, bills, internet, subscriptions' },
  { value: 'yearly', label: 'Every year', hint: 'Insurance, memberships' },
];
const MODE_LABEL: Record<SplitMode, string> = {
  equal: 'Equally', exact: 'By amounts', percent: 'By percent', shares: 'By shares', adjustment: 'With adjustments', itemized: 'By items',
};

type ItemRow = { key: string; name: string; amount: string; kind: Item['kind']; assignedTo: ID[] };

// S17 add or edit an expense, with S18 (who paid) and S19 (how to split) as sheets.
export default function AddExpense() {
  const params = useLocalSearchParams<{ group?: string; friend?: string; edit?: string }>();
  const { c, scheme } = useTheme();
  const s = useAppState();
  const me = s.me!;
  const groups = useGroups();
  const people = usePeople();
  const editing = params.edit ? s.expenses[params.edit] : undefined;

  const initialGroup = editing ? editing.groupId : params.group ?? null;
  const membersOf = (g: ID | null) => (g ? s.members.filter((m) => m.groupId === g && !m.leftAt).map((m) => m.profileId) : []);
  const [groupId, setGroupId] = useState<ID | null>(initialGroup);
  const [who, setWho] = useState<ID[]>(() => editing ? editing.shares.map((x) => x.profileId)
    : initialGroup ? membersOf(initialGroup) : params.friend ? [me, params.friend] : [me]);
  const [description, setDescription] = useState(editing?.description ?? '');
  const [code, setCode] = useState(editing?.currency ?? (initialGroup ? s.groups[initialGroup]?.defaultCurrency : undefined) ?? s.profiles[me].defaultCurrency);
  const [amount, setAmount] = useState(editing ? String(editing.cost / 10 ** cur(editing.currency).decimals) : '');
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? 1);
  const [categoryTouched, setCategoryTouched] = useState(!!editing);
  const [date, setDate] = useState(editing?.date ?? day(0));
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [repeat, setRepeat] = useState<Repeat>(editing?.repeat ?? 'never');
  // Receipt: the one already saved (a path), a new one picked here, or none.
  const [keptReceipt, setKeptReceipt] = useState<string | undefined>(editing?.receiptPath);
  const [newReceipt, setNewReceipt] = useState<PickedReceipt | null>(null);
  const [picking, setPicking] = useState(false);
  const keptUri = useReceiptUri(newReceipt ? undefined : keptReceipt);
  const receiptShown = newReceipt?.uri ?? keptUri;
  const [refund, setRefund] = useState(!!editing?.isRefund);
  const [payer, setPayer] = useState<ID | 'multiple'>(() => {
    if (!editing) return me;
    const ps = editing.shares.filter((x) => (editing.isRefund ? x.owed : x.paid) > 0);
    return ps.length === 1 ? ps[0].profileId : 'multiple';
  });
  const [paidBy, setPaidBy] = useState<Record<ID, string>>({});
  const [mode, setMode] = useState<SplitMode>(editing && editing.splitType !== 'payment' ? editing.splitType : 'equal');
  const [included, setIncluded] = useState<Record<ID, boolean>>(() =>
    editing?.splitType === 'equal' ? Object.fromEntries(editing.shares.map((x) => [x.profileId, (editing.isRefund ? x.paid : x.owed) > 0])) : {});
  const [values, setValues] = useState<Record<ID, string>>(() => editing ? Object.fromEntries(editing.shares.map((x) => [x.profileId,
    editing.splitType === 'exact' ? String((editing.isRefund ? x.paid : x.owed) / 10 ** cur(editing.currency).decimals) : x.input !== undefined ? String(x.input) : ''])) : {});
  const [items, setItems] = useState<ItemRow[]>(() => (editing?.items ?? []).map((i, k) => ({ key: String(k), name: i.name, amount: String(i.amount / 100), kind: i.kind, assignedTo: i.assignedTo })));
  const [sheet, setSheet] = useState<null | 'payer' | 'split' | 'people' | 'group' | 'category' | 'currency' | 'date' | 'repeat'>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [clientId] = useState(() => editing?.clientId ?? uid());

  const typed = parseAmount(amount, code) ?? 0;
  // One expense in another currency, converted to the group's (fixes.md #3). Off by default.
  const groupCode = groupId ? s.groups[groupId]?.defaultCurrency : undefined;
  const canConvert = !!groupCode && groupCode !== code;
  const [convertOn, setConvertOn] = useState(false);
  const [rates, setRates] = useState<Rates | null>(null);
  useEffect(() => { if (canConvert && convertOn) loadRates().then(setRates); }, [canConvert, convertOn]);
  const converting = canConvert && convertOn;
  const effCode = converting ? groupCode! : code;
  const convertedCost = converting && rates ? convert(typed, code, groupCode!, rates) : null;
  const cost = converting ? convertedCost ?? 0 : typed;
  const minor = (t: string) => parseAmount(t || '0', effCode) ?? 0;
  const name = (id: ID) => (id === me ? 'you' : s.profiles[id]?.name.split(' ')[0] ?? 'someone');

  const split = useMemo(() => {
    const input: SplitInput = {
      type: mode, people: who, included,
      values: Object.fromEntries(who.map((id) => [id, mode === 'exact' || mode === 'adjustment' ? minor(values[id] ?? '') : Number(values[id] || 0)])),
      items: items.map((i) => ({ name: i.name, amount: parseAmount(i.amount || '0', effCode) ?? 0, kind: i.kind, assignedTo: i.assignedTo })),
    };
    return computeOwed(cost, input);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, who, included, values, items, cost, code, effCode]);

  const paid: Record<ID, number> = payer === 'multiple' ? Object.fromEntries(who.map((id) => [id, minor(paidBy[id] ?? '')])) : { [payer]: cost };
  const paidSum = Object.values(paid).reduce((a, b) => a + b, 0);
  const rows = who.map((id) => ({
    id, name: id === me ? `${s.profiles[me].name} (you)` : s.profiles[id]?.name ?? '?',
    input: values[id] ?? '', amount: split.owed[id] ?? 0, included: included[id] !== false,
  }));
  const splitBad = !!split.error && cost > 0;
  const payBad = payer === 'multiple' && paidSum !== cost && cost > 0;

  const onDescription = (t: string) => {
    setDescription(t);
    // The icon follows what is typed, English or Roman Urdu ("khana" is food), until a category is picked by hand.
    if (!categoryTouched) setCategoryId(guessCategory(t) ?? 1);
  };
  const chooseGroup = (g: ID | null) => {
    setGroupId(g); setSheet(null);
    setWho(g ? membersOf(g) : who.filter((id) => id === me || !groupId).slice(0, Math.max(1, who.length)));
    if (g) setCode(s.groups[g].defaultCurrency);
  };

  const save = async () => {
    setError('');
    if (!description.trim()) { setError('Add a short description, like "Groceries"'); return; }
    if (typed <= 0) { setError('Enter the amount'); return; }
    if (converting && !convertedCost) { setError(`No exchange rate for ${code} right now. Turn conversion off to keep it in ${code}.`); return; }
    if (who.length < 2) { setError('Add at least one other person'); setSheet('people'); return; }
    if (payBad) { setError(`What people paid adds up to ${formatMoney(paidSum, effCode)}, not ${formatMoney(cost, effCode)}`); setSheet('payer'); return; }
    if (split.error) { setError(split.error); setSheet('split'); return; }
    // People left out of this one (nothing paid, nothing owed) are not stored on it.
    const shares = makeShares(who, paid, split.owed, refund).filter((x) => x.paid || x.owed).map((x) => ({
      ...x, input: mode === 'percent' || mode === 'shares' ? Number(values[x.profileId] || 0) : undefined,
    }));
    const bad = validateShares(cost, shares);
    if (bad) { setError(bad); return; }
    setBusy(true);
    try {
      const receiptPath = newReceipt ? await uploadReceipt(newReceipt.base64) : keptReceipt;
      const id = await saveExpense({
        id: editing?.id, clientId, groupId, description, cost, currency: effCode, categoryId, date, splitType: mode,
        notes: converting && rates ? [notes.trim(), `Paid ${formatMoney(typed, code)}, converted at ${rateLabel(code, effCode, rates)} (${RATES_CREDIT})`].filter(Boolean).join('\n') : notes,
        isRefund: refund, repeat, shares, receiptPath,
        items: mode === 'itemized' ? items.map((i) => ({ name: i.name || 'Item', amount: parseAmount(i.amount || '0', effCode) ?? 0, kind: i.kind, assignedTo: i.assignedTo })) : undefined,
      });
      if (editing && router.canGoBack()) router.back(); else router.replace(`/expense/${id}`);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  const Cat = category(categoryId).icon;
  const catTint = tintOf(categoryId, scheme === 'dark');
  const sharers = who.filter((id) => (split.owed[id] ?? 0) > 0);
  const amounts = sharers.map((id) => split.owed[id]);
  const splitDetail = splitBad ? 'Does not add up' : cost <= 0 || !sharers.length ? `${who.length} people`
    : amounts.every((a) => Math.abs(a - amounts[0]) <= 1) ? `${formatMoney(amounts[0], effCode)} each` : `${sharers.length} people, own amounts`;
  const candidates = groupId ? membersOf(groupId) : [me, ...people.map((p) => p.person.id)];

  return (
    <Screen back="close" title={editing ? 'Edit expense' : 'Add an expense'}
      footer={<View style={{ gap: space[2] }}>
        {error ? <Text variant="sm" tone="danger" accessibilityLiveRegion="polite">{error}</Text> : null}
        <Button label={editing ? 'Save changes' : 'Save expense'} variant="primary" size="lg" full loading={busy} onPress={save} />
      </View>}>
      {/* Where it goes: a group, or just between you and some friends. */}
      <Segmented value={groupId ? 'group' : 'friends'} onChange={(v) => { if (v === 'group') setSheet('group'); else { chooseGroup(null); setSheet('people'); } }}
        options={[{ value: 'group', label: 'In a group' }, { value: 'friends', label: 'With friends, no group' }]} />
      <ListRow title={groupId ? s.groups[groupId]?.name ?? 'Group' : 'No group'} subtitle={`With ${who.filter((x) => x !== me).map(name).join(', ') || 'nobody yet'}`}
        leading={groupId ? <Avatar name={s.groups[groupId]?.name ?? ''} group={s.groups[groupId]?.type} size={40} /> : <Users size={24} color={c.text} />}
        chevron onPress={() => setSheet(groupId ? 'group' : 'people')} />
      {!groupId && <Button label="Choose people" size="sm" variant="secondary" onPress={() => setSheet('people')} />}

      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space[3] }}>
        <View style={{ paddingBottom: space[5] }}>
          <Pressable onPress={() => setSheet('category')} accessibilityRole="button" accessibilityLabel={`Category: ${category(categoryId).name}, change`} ring={radius.md}
            style={{ width: 52, height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: catTint.bg }}>
            <Cat size={26} color={catTint.fg} />
          </Pressable>
        </View>
        <View style={{ flex: 1 }}>
          <TextField label="Description" value={description} onChangeText={onDescription} placeholder="Groceries, dinner, fuel..." autoFocus={!editing} maxLength={120}
            helper={`${category(categoryId).name}${!categoryTouched && categoryId !== 1 ? ', from what you typed' : ''}. Tap the icon to change.`} />
        </View>
      </View>

      <AmountInput value={amount} onChangeText={setAmount} code={code} onCurrencyPress={() => setSheet('currency')} />
      {canConvert && (
        <ListRow title={`Convert to ${groupCode}`} leading={<ArrowRightLeft size={22} color={c.text} />}
          subtitle={!convertOn ? `Keep it in ${code}, or count it in the group's currency` : !rates ? "Getting today's rate..."
            : convertedCost === null ? `No rate for ${code}` : `${formatMoney(convertedCost, groupCode!)} · ${rateLabel(code, groupCode!, rates)}`}
          trailing={<Toggle value={convertOn} onValueChange={setConvertOn} label={`Convert to ${groupCode}`} />} />
      )}
      {converting && rates ? <Text variant="xs" tone="faint">{RATES_CREDIT}</Text> : null}

      {/* Who paid and how it is split, as two cards with what each person pays. */}
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        <ChoiceCard label={refund ? 'Refunded to' : 'Paid by'} a11y="Who paid, change" onPress={() => setSheet('payer')} invalid={payBad}
          title={payer === 'multiple' ? `${Object.values(paid).filter((v) => v > 0).length} people` : payer === me ? 'You' : s.profiles[payer as ID]?.name.split(' ')[0] ?? 'Someone'}
          detail={payBad ? 'Does not add up' : cost > 0 ? formatMoney(cost, effCode) : undefined}
          leading={payer === 'multiple' ? <Users size={28} color={c.text} /> : <Avatar name={s.profiles[payer as ID]?.name ?? '?'} uri={s.profiles[payer as ID]?.avatarUrl} size={32} />} />
        <ChoiceCard label="Split" a11y="How it is split, change" onPress={() => setSheet('split')} invalid={splitBad}
          title={MODE_LABEL[mode]} detail={splitDetail}
          leading={<View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Divide size={18} color={c.accentText} /></View>} />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        <Button size="sm" variant="secondary" label={dayLabel(date)} icon={<CalendarDays size={16} color={c.text} />} onPress={() => setSheet('date')} />
        <Button size="sm" variant={repeat === 'never' ? 'secondary' : 'ink'} label={REPEATS.find((r) => r.value === repeat)!.label}
          icon={<RepeatIcon size={16} color={repeat === 'never' ? c.text : c.onInk} />} onPress={() => setSheet('repeat')} />
      </View>
      <ReceiptField uri={receiptShown} busy={picking}
        onPick={async () => {
          setPicking(true); setError('');
          try { const r = await pickReceipt(); if (r) setNewReceipt(r); } catch (e) { setError((e as Error).message); } finally { setPicking(false); }
        }}
        onRemove={() => { setNewReceipt(null); setKeptReceipt(undefined); }} />
      <ListRow title="This is a refund" subtitle="Money that came back, shared out the same way" leading={<Undo2 size={22} color={c.text} />}
        trailing={<Toggle value={refund} onValueChange={setRefund} label="This is a refund" />} />
      <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} multiline maxLength={2000} />

      {/* S18 who paid */}
      <Sheet visible={sheet === 'payer'} title={refund ? 'Who got the refund?' : 'Who paid?'} onClose={() => setSheet(null)}>
        <ScrollView style={{ maxHeight: 420 }}>
          {who.map((id) => (
            <ListRow key={id} title={id === me ? 'You' : s.profiles[id]?.name} leading={<Avatar name={s.profiles[id]?.name ?? '?'} uri={s.profiles[id]?.avatarUrl} size={40} />}
              trailing={payer === id ? <Text variant="label" tone="accent">Selected</Text> : undefined}
              onPress={() => { setPayer(id); setSheet(null); }} />
          ))}
          <ListRow title="More than one person" subtitle="Enter what each paid" trailing={payer === 'multiple' ? <Text variant="label" tone="accent">Selected</Text> : undefined}
            onPress={() => setPayer('multiple')} />
          {payer === 'multiple' && (
            <View style={{ gap: space[3], padding: space[2] }}>
              {who.map((id) => (
                <TextField key={id} label={id === me ? 'You paid' : `${s.profiles[id]?.name} paid`} value={paidBy[id] ?? ''} keyboardType="decimal-pad"
                  onChangeText={(t) => setPaidBy((p) => ({ ...p, [id]: t }))} />
              ))}
              <Text variant="label" tone={payBad ? 'owe' : 'muted'}>{`${formatMoney(paidSum, effCode)} of ${formatMoney(cost, effCode)}`}</Text>
              <Button label="Done" full onPress={() => setSheet(null)} disabled={payBad} />
            </View>
          )}
        </ScrollView>
      </Sheet>

      {/* S19 how to split */}
      <Sheet visible={sheet === 'split'} title="How to split it" onClose={() => setSheet(null)}>
        <Segmented<SplitMode> value={mode} onChange={setMode} options={[
          { value: 'equal', label: 'Equally' }, { value: 'exact', label: 'Amounts' }, { value: 'percent', label: '%' },
          { value: 'shares', label: 'Shares' }, { value: 'adjustment', label: '+/-' }, { value: 'itemized', label: 'Items' }]} />
        <ScrollView style={{ maxHeight: 420 }}>
          {mode === 'itemized' ? (
            <ItemsEditor items={items} setItems={setItems} people={who} name={(id) => (id === me ? 'You' : s.profiles[id]?.name ?? '?')} code={effCode} />
          ) : null}
          {mode === 'itemized' ? (
            <View style={{ gap: space[2] }}>
              {rows.map((r) => (
                <View key={r.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space[2] }}>
                  <Text variant="label">{r.name}</Text>
                  <Text variant="label" numeric>{formatMoney(r.amount, code)}</Text>
                </View>
              ))}
              <Text variant="label" tone={split.left === 0 ? 'muted' : 'owe'} style={{ paddingHorizontal: space[2] }}>
                {split.left === 0 ? 'Adds up' : `${formatMoney(Math.abs(split.left), code)} ${split.left > 0 ? 'not assigned yet' : 'too much'}`}
              </Text>
            </View>
          ) : (
            <SplitEditor mode={mode} rows={rows} code={effCode} total={cost}
              onToggle={(id) => setIncluded((x) => ({ ...x, [id]: x[id] === false }))}
              onInput={(id, t) => setValues((v) => ({ ...v, [id]: t }))} />
          )}
          {split.error && cost > 0 ? <Text variant="sm" tone="owe" style={{ paddingTop: space[2] }}>{split.error}</Text> : null}
        </ScrollView>
        <Button label="Done" full onPress={() => setSheet(null)} />
      </Sheet>

      {/* People for an expense outside a group */}
      <Sheet visible={sheet === 'people'} title="Who is in this expense?" onClose={() => setSheet(null)}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {who.map((id) => <Chip key={id} name={id === me ? 'You' : s.profiles[id]?.name ?? '?'} onRemove={id === me ? undefined : () => setWho((w) => w.filter((x) => x !== id))} />)}
        </View>
        <ScrollView style={{ maxHeight: 320 }}>
          {candidates.filter((id) => !who.includes(id)).map((id) => (
            <ListRow key={id} title={s.profiles[id]?.name ?? '?'} leading={<Avatar name={s.profiles[id]?.name ?? '?'} uri={s.profiles[id]?.avatarUrl} size={40} invited={s.profiles[id]?.status === 'invited'} />}
              trailing={<Plus size={20} color={c.text} />} onPress={() => setWho((w) => [...w, id])} />
          ))}
          {!groupId && <ListRow title="Someone new" subtitle="Add them as a friend first" chevron onPress={() => { setSheet(null); router.push('/friends/add'); }} />}
        </ScrollView>
        <Button label="Done" full onPress={() => setSheet(null)} />
      </Sheet>

      <Sheet visible={sheet === 'group'} title="Which group?" onClose={() => setSheet(null)}>
        <ScrollView style={{ maxHeight: 420 }}>
          {groups.map(({ group }) => (
            <ListRow key={group.id} title={group.name} leading={<Avatar name={group.name} group={group.type} size={40} />}
              trailing={group.id === groupId ? <Text variant="label" tone="accent">Selected</Text> : <ChevronRight size={20} color={c.textFaint} />}
              onPress={() => chooseGroup(group.id)} />
          ))}
          <ListRow title="No group" subtitle="Just between you and some friends" onPress={() => chooseGroup(null)} />
        </ScrollView>
      </Sheet>

      <Sheet visible={sheet === 'repeat'} title="Does it repeat?" onClose={() => setSheet(null)}>
        <Text variant="sm" tone="muted">On each date, zeroed adds a copy by itself, split the same way, and tells everyone in it.</Text>
        <View>
          {REPEATS.map((r) => (
            <ListRow key={r.value} title={r.label} subtitle={r.hint}
              trailing={repeat === r.value ? <Text variant="label" tone="accent">Selected</Text> : undefined}
              onPress={() => { setRepeat(r.value); setSheet(null); }} />
          ))}
        </View>
      </Sheet>

      <Sheet visible={sheet === 'date'} title="When was it?" onClose={() => setSheet(null)}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {[0, -1, -2, -3, -7].map((d) => (
            <Button key={d} size="sm" variant={date === day(d) ? 'ink' : 'secondary'} label={d === -7 ? 'A week ago' : dayLabel(day(d))} onPress={() => { setDate(day(d)); setSheet(null); }} />
          ))}
        </View>
        <TextField label="Or type a date (YYYY-MM-DD)" value={date} onChangeText={setDate} maxLength={10}
          error={/^\d{4}-\d{2}-\d{2}$/.test(date) ? undefined : 'Use the form 2026-10-11'} />
        <Button label="Done" full onPress={() => setSheet(null)} disabled={!/^\d{4}-\d{2}-\d{2}$/.test(date)} />
      </Sheet>

      <CategorySheet visible={sheet === 'category'} value={categoryId} onClose={() => setSheet(null)}
        onPick={(x) => { setCategoryId(x); setCategoryTouched(true); setSheet(null); }} />
      <CurrencySheet visible={sheet === 'currency'} value={code} onClose={() => setSheet(null)} onPick={(x) => { setCode(x); setSheet(null); }} />
    </Screen>
  );
}

function ItemsEditor({ items, setItems, people, name, code }: {
  items: ItemRow[]; setItems: (f: (i: ItemRow[]) => ItemRow[]) => void; people: ID[]; name: (id: ID) => string; code: string;
}) {
  const { c } = useTheme();
  const set = (key: string, patch: Partial<ItemRow>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  return (
    <View style={{ gap: space[3], paddingBottom: space[4] }}>
      <Text variant="sm" tone="muted">{`Add each item and who had it. Tax and tip are shared in proportion; a discount comes off. Amounts in ${code}.`}</Text>
      {items.map((it) => (
        <View key={it.key} style={{ gap: space[2], padding: space[3], borderRadius: radius.md, backgroundColor: c.surface2 }}>
          <View style={{ flexDirection: 'row', gap: space[2], alignItems: 'flex-end' }}>
            <View style={{ flex: 2 }}><TextField label={it.kind === 'item' ? 'Item' : it.kind === 'discount' ? 'Discount' : it.kind === 'tax' ? 'Tax' : 'Tip'} value={it.name} onChangeText={(t) => set(it.key, { name: t })} /></View>
            <View style={{ flex: 1 }}><TextField label="Amount" value={it.amount} keyboardType="decimal-pad" onChangeText={(t) => set(it.key, { amount: t })} /></View>
            <IconButton icon={Trash2} label="Remove item" onPress={() => setItems((xs) => xs.filter((x) => x.key !== it.key))} />
          </View>
          {it.kind === 'item' && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[1] }}>
              {people.map((id) => {
                const on = it.assignedTo.includes(id);
                return <Button key={id} size="sm" variant={on ? 'ink' : 'ghost'} label={name(id)}
                  onPress={() => set(it.key, { assignedTo: on ? it.assignedTo.filter((x) => x !== id) : [...it.assignedTo, id] })} />;
              })}
            </View>
          )}
        </View>
      ))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        {(['item', 'tax', 'tip', 'discount'] as const).map((k) => (
          <Button key={k} size="sm" variant="secondary" label={`+ ${k[0].toUpperCase()}${k.slice(1)}`}
            onPress={() => setItems((xs) => [...xs, { key: String(Date.now() + xs.length), name: '', amount: '', kind: k, assignedTo: [] }])} />
        ))}
      </View>
    </View>
  );
}

