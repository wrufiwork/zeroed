import { useMemo, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import {
  Car, Coffee, Home, Lightbulb, Plane, Plus, ShoppingCart, Search, Settings, UtensilsCrossed,
} from 'lucide-react-native';
import { allocate } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { layout, light, radius, space, type } from '@/theme/tokens';
import {
  ActivityRow, AmountInput, Avatar, Bars, Button, CategoryTile, Chip, CommentBubble, EmptyState, ExpenseRow, IconButton,
  ListRow, Mark, Money, SectionHeader, Segmented, SentencePicker, Sheet, SplitEditor, Text, TextField, Toast, Toggle,
  type SplitMode,
} from '@/ui';

// The design system check: every primitive, every state, both themes.
// Not linked from the app; open /design.

const PEOPLE = [
  { id: 'a', name: 'Ana Malik' },
  { id: 'b', name: 'Bilal Khan' },
  { id: 'c', name: 'Sara Ahmed' },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space[4], paddingVertical: space[7], borderTopWidth: 2, borderColor: c.text }}>
      <Text variant="xl" accessibilityRole="header">{title}</Text>
      {children}
    </View>
  );
}

const Row = ({ children, wrap = true }: { children: ReactNode; wrap?: boolean }) => (
  <View style={{ flexDirection: 'row', flexWrap: wrap ? 'wrap' : 'nowrap', gap: space[3], alignItems: 'center' }}>{children}</View>
);

function Card({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, paddingVertical: space[2] }}>{children}</View>;
}

export default function Design() {
  const { c, scheme, setOverride } = useTheme();
  const [amount, setAmount] = useState('1500');
  const [mode, setMode] = useState<SplitMode>('equal');
  const [included, setIncluded] = useState<Record<string, boolean>>({ a: true, b: true, c: true });
  const [pct, setPct] = useState<Record<string, string>>({ a: '50', b: '30', c: '10' });
  const [simplify, setSimplify] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [name, setName] = useState('');
  const total = Math.round(Number(amount || 0) * 100);

  const rows = useMemo(() => {
    const ids = PEOPLE.map((p) => p.id).sort();
    const weights = ids.map((id) => (mode === 'equal' ? (included[id] ? 1 : 0) : Number(pct[id] || 0)));
    const amounts = mode === 'equal'
      ? (weights.some((w) => w > 0) ? allocate(total, weights) : weights.map(() => 0))
      : weights.map((w) => Math.round((total * w) / 100));
    return PEOPLE.map((p) => ({
      ...p, input: pct[p.id] ?? '', included: mode === 'equal' ? included[p.id] : true, amount: amounts[ids.indexOf(p.id)],
    }));
  }, [mode, included, pct, total]);

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: layout['content-max'], padding: space[4], paddingBottom: space[10] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space[6] }}>
          <Row wrap={false}>
            <Mark size={36} />
            <Text variant="display">design</Text>
          </Row>
          <Segmented options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]}
            value={scheme} onChange={(v) => setOverride(v)} />
        </View>

        <Section title="Colour roles">
          <Row>
            {(Object.keys(light) as (keyof typeof light)[]).map((k) => (
              <View key={k} style={{ width: 104, gap: space[1] }}>
                <View style={{ height: 48, borderRadius: radius.sm, backgroundColor: c[k], borderWidth: 1, borderColor: c.border }} />
                <Text variant="xs">{k}</Text>
                <Text variant="xs" tone="muted">{c[k]}</Text>
              </View>
            ))}
          </Row>
        </Section>

        <Section title="Type">
          {(Object.keys(type) as (keyof typeof type)[]).reverse().map((k) => (
            <Row key={k} wrap={false}>
              <Text variant="xs" tone="muted" style={{ width: 64 }}>{`${k} ${type[k].size}`}</Text>
              <Text variant={k} numberOfLines={1} style={{ flex: 1 }}>{k === 'money' || k === 'display' ? 'Rs 12,450' : 'Everyone is even'}</Text>
            </Row>
          ))}
        </Section>

        <Section title="Buttons">
          <Row>
            <Button label="Save expense" variant="primary" size="lg" />
            <Button label="Settle up" />
            <Button label="Balances" variant="secondary" />
            <Button label="Totals" variant="ghost" />
            <Button label="Delete" variant="danger" />
          </Row>
          <Row>
            <Button label="Saving" variant="primary" loading />
            <Button label="Disabled" disabled />
            <Button label="Small" size="sm" variant="secondary" />
            <IconButton icon={Search} label="Search" />
            <IconButton icon={Settings} label="Group settings" variant="filled" />
            <IconButton icon={Plus} label="Add expense" variant="fab" />
          </Row>
        </Section>

        <Section title="Money">
          <Card>
            <View style={{ padding: space[5], gap: space[1] }}>
              <Text variant="sm" tone="muted">Overall, you are owed</Text>
              <Money amount={1245000} code="PKR" size="hero" caption={false} align="left" />
            </View>
          </Card>
          <Row>
            <Money amount={4250} code="USD" />
            <Money amount={-123450} code="PKR" />
            <Money amount={0} code="PKR" />
            <Money amount={3001} code="JPY" size="header" />
            <Money amount={-1500} code="EUR" more={1} />
          </Row>
        </Section>

        <Section title="Avatars">
          <Row>
            {[24, 32, 40, 56, 88].map((s) => <Avatar key={s} name="Ana Malik" size={s as 24} />)}
            <Avatar name="Bilal Khan" />
            <Avatar name="Sara Ahmed" />
            <Avatar name="Zain" invited />
            <Avatar name="Flat 4B" group="home" size={56} />
            <Avatar name="Hunza" group="trip" size={56} />
          </Row>
        </Section>

        <Section title="Rows">
          <Card>
            <ListRow title="Flat 4B" subtitle="Home · 4 people" leading={<Avatar name="Flat 4B" group="home" />}
              trailing={<Money amount={-42000} code="PKR" />} onPress={() => {}} />
            <ListRow title="Hunza trip" subtitle="Trip · 6 people" leading={<Avatar name="Hunza" group="trip" />}
              trailing={<Money amount={185000} code="PKR" />} onPress={() => {}} />
            <ListRow title="Sara Ahmed" leading={<Avatar name="Sara Ahmed" />} trailing={<Money amount={0} code="PKR" />} onPress={() => {}} />
            <ListRow title="Simplify debts" subtitle="Fewer payments, same totals"
              trailing={<Toggle value={simplify} onValueChange={setSimplify} label="Simplify debts" />} />
            <ListRow title="Leave group" destructive chevron onPress={() => {}} />
          </Card>
          <Card>
            <SectionHeader title="October 2026" />
            <ExpenseRow date={new Date(2026, 9, 11)} icon={ShoppingCart} description="Groceries" who="Ana paid Rs 4,500" yourShare={-150000} code="PKR" />
            <ExpenseRow date={new Date(2026, 9, 9)} icon={Lightbulb} description="Electricity bill" who="You paid Rs 9,800" yourShare={735000} code="PKR" recurring receipt />
            <ExpenseRow date={new Date(2026, 9, 8)} icon={Car} description="Careem to airport" who="Bilal paid Rs 1,200" yourShare={-40000} code="PKR" pending />
            <ExpenseRow date={new Date(2026, 9, 7)} icon={Coffee} description="Tea" who="Sara paid Rs 600" yourShare={0} code="PKR" deleted />
            <ExpenseRow date={new Date(2026, 9, 5)} icon={Car} description="Payment" who="Bilal paid you Rs 2,000" yourShare={0} code="PKR" kind="payment" />
          </Card>
          <Card>
            <ActivityRow avatar={<Avatar name="Bilal Khan" />} when="2 min ago" delta={{ amount: -40000, code: 'PKR' }} unread>
              <Text variant="sm" weight="700">Bilal</Text> added <Text variant="sm" weight="700">Careem to airport</Text> in Hunza trip
            </ActivityRow>
            <ActivityRow avatar={<Avatar name="Sara Ahmed" />} when="Yesterday"
              action={<Button label="Restore" size="sm" variant="secondary" />}>
              <Text variant="sm" weight="700">Sara</Text> deleted <Text variant="sm" weight="700">Tea</Text>
            </ActivityRow>
          </Card>
        </Section>

        <Section title="Add expense">
          <Card>
            <View style={{ padding: space[5], gap: space[5] }}>
              <Row>
                <Text variant="label" tone="muted">With you and</Text>
                <Chip name="Bilal Khan" onRemove={() => {}} />
                <Chip name="Zain" invited onRemove={() => {}} />
              </Row>
              <TextField label="Description" placeholder="What was it for?" value={name} onChangeText={setName} />
              <TextField label="Notes" value="" error="Notes can be up to 2,000 characters" />
              <AmountInput value={amount} onChangeText={setAmount} code="PKR" />
              <SentencePicker parts={['Paid by', { text: 'you', label: 'Paid by you, change', onPress: () => setSheet(true) },
                'and split', { text: mode === 'equal' ? 'equally' : mode, label: 'Split, change', onPress: () => {} }]} />
              <SentencePicker parts={['Paid by', { text: 'you', label: 'Paid by you', onPress: () => {} },
                'and split', { text: 'by percent', label: 'Split does not add up', onPress: () => {}, invalid: true }]} />
            </View>
          </Card>
          <Segmented<SplitMode> value={mode} onChange={setMode} options={[
            { value: 'equal', label: 'Equally' }, { value: 'percent', label: 'Percent' }, { value: 'exact', label: 'Exact' },
            { value: 'shares', label: 'Shares' }, { value: 'adjustment', label: 'Adjust' },
          ]} />
          <Card>
            <View style={{ padding: space[3] }}>
              <SplitEditor mode={mode} rows={rows} code="PKR" total={total}
                onToggle={(id) => setIncluded((s) => ({ ...s, [id]: !s[id] }))}
                onInput={(id, t) => setPct((s) => ({ ...s, [id]: t }))} />
            </View>
          </Card>
          <Text variant="label" tone="muted">Category</Text>
          <Row>
            <CategoryTile icon={UtensilsCrossed} name="Food" selected />
            <CategoryTile icon={Home} name="Rent" />
            <CategoryTile icon={Car} name="Transport" />
            <CategoryTile icon={Plane} name="Travel" />
            <CategoryTile icon={Lightbulb} name="Bills" />
          </Row>
        </Section>

        <Section title="Feedback">
          <Toast kind="success" message="Expense added" />
          <Toast kind="undo" message="Expense deleted" onAction={() => {}} />
          <Toast kind="offline" message="Saved on this phone. It will sync when you are back online." />
          <Toast kind="error" message="Could not save. Check your connection." />
          <Button label="Open a sheet" variant="secondary" onPress={() => setSheet(true)} />
          <Card><EmptyState title="Nothing here yet" body="Add the first expense and zeroed keeps track of who owes who."
            action={{ label: 'Add an expense', onPress: () => {} }} /></Card>
        </Section>

        <Section title="Comments and charts">
          <Card>
            <View style={{ padding: space[4], gap: space[3] }}>
              <CommentBubble system body="Ana added this expense" when="Oct 11" />
              <CommentBubble author="Bilal" body="Was the delivery fee included?" when="10:42" />
              <CommentBubble mine body="Yes, Rs 150 delivery" when="10:44" />
              <CommentBubble mine body="Sending this one" when="" state="sending" />
              <CommentBubble mine body="And this failed" when="" state="failed" />
            </View>
          </Card>
          <Card>
            <View style={{ padding: space[5] }}>
              <Bars code="PKR" data={[
                { label: 'May', value: 4200000 }, { label: 'Jun', value: 3100000 }, { label: 'Jul', value: 5600000 },
                { label: 'Aug', value: 2800000 }, { label: 'Sep', value: 4900000 }, { label: 'Oct', value: 3700000 },
              ]} />
            </View>
          </Card>
        </Section>
      </View>

      <Sheet visible={sheet} title="Who paid?" onClose={() => setSheet(false)}>
        {PEOPLE.map((p) => (
          <ListRow key={p.id} title={p.name} leading={<Avatar name={p.name} />} onPress={() => setSheet(false)} />
        ))}
        <Button label="More than one person" variant="secondary" full onPress={() => setSheet(false)} />
      </Sheet>
    </ScrollView>
  );
}
