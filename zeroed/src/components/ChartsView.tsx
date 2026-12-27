import { useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { ChevronLeft, ChevronRight, CalendarRange } from 'lucide-react-native';
import { router } from 'expo-router';
import { category } from '@/data/categories';
import { useAppState } from '@/data/hooks';
import type { Expense, Profile } from '@/data/types';
import { formatMoney } from '@/lib/money';
import { Panel, Screen } from './Screen';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, EmptyState, IconButton, Pressable, SectionHeader, Segmented, Sheet, Text } from '@/ui';
import { day } from '@/data/ids';

// S12 charts. Free here (fixes.md). Every number is written out, never only drawn.
type Range = 'today' | '3' | '6' | '12' | 'all' | 'custom';
type Unit = 'month' | 'quarter' | 'year';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const label = (k: string) => MONTHS[Number(k.slice(5, 7)) - 1];
const longLabel = (k: string) => `${label(k)} ${k.slice(0, 4)}`;
const addMonths = (k: string, n: number) => monthKey(new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1 + n, 1));
const monthsBetween = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7)) + 1;
const quarter = (k: string) => Math.floor((Number(k.slice(5, 7)) - 1) / 3) + 1;
/** Long ranges are drawn by quarter or year, so every bar stays readable and nothing falls off the total. */
const bucketOf = (k: string, unit: Unit) => (unit === 'month' ? k : unit === 'quarter' ? `${k.slice(0, 4)}-Q${quarter(k)}` : k.slice(0, 4));
const bucketLabels = (k: string, unit: Unit) => (unit === 'month' ? { short: label(k), long: longLabel(k) }
  : unit === 'quarter' ? { short: `Q${quarter(k)} '${k.slice(2, 4)}`, long: `Q${quarter(k)} ${k.slice(0, 4)}` } : { short: k.slice(0, 4), long: k.slice(0, 4) });
const net = (e: Expense) => (e.isRefund ? -e.cost : e.cost);
const short = (v: number, code: string) => formatMoney(v, code).replace(/\.\d+$/, '');

/** Charts for any set of expenses: a group's, or everything shared with one friend. */
export function ChartsView({ title, label, expenses, members, code }: {
  title: string; label: string; expenses: Expense[]; members: Profile[]; code: string;
}) {
  const { c } = useTheme();
  const me = useAppState().me;
  const [range, setRange] = useState<Range>('6');
  const [picked, setPicked] = useState<number | null>(null);
  const [custom, setCustom] = useState<{ from: string; to: string } | null>(null);
  const [pickEnd, setPickEnd] = useState<null | 'from' | 'to'>(null);
  const palette = [c.accent, c.owe, c.text, c.success, c.warning, c.borderInput];

  const view = useMemo(() => {
    const all = expenses.filter((e) => !e.isPayment);
    const spend = all.filter((e) => e.currency === code);
    const otherCurrency = all.length - spend.length;
    // The range in months, from its first month to its last, empty months included.
    const now = monthKey(new Date());
    const first = spend.reduce((m, e) => (e.date.slice(0, 7) < m ? e.date.slice(0, 7) : m), now);
    const last = spend.reduce((m, e) => (e.date.slice(0, 7) > m ? e.date.slice(0, 7) : m), now);
    let from = range === 'today' ? now : range === 'all' ? first : range === 'custom' && custom ? custom.from : addMonths(now, -(Number(range) - 1));
    let to = range === 'today' || range === 'all' ? (range === 'all' ? last : now) : range === 'custom' && custom ? custom.to : now;
    if (from > to) [from, to] = [to, from];
    const span = monthsBetween(from, to);
    const unit: Unit = span <= 24 ? 'month' : span <= 72 ? 'quarter' : 'year';
    const today = day(0);
    const inRange = range === 'today' ? spend.filter((e) => e.date === today)
      : spend.filter((e) => e.date.slice(0, 7) >= from && e.date.slice(0, 7) <= to);
    const buckets = new Map<string, { key: string; short: string; long: string; items: Expense[] }>();
    for (let k = from; k <= to; k = addMonths(k, 1)) {
      const b = bucketOf(k, unit);
      if (!buckets.has(b)) buckets.set(b, { key: b, ...bucketLabels(k, unit), items: [] });
    }
    inRange.forEach((e) => buckets.get(bucketOf(e.date.slice(0, 7), unit))?.items.push(e));
    const byMonth = [...buckets.values()].map((b) => ({
      key: b.key, short: b.short, long: b.long, count: b.items.length, top: topCategory(b.items),
      value: Math.max(0, b.items.reduce((t, e) => t + net(e), 0)),
    }));
    const total = byMonth.reduce((t, m) => t + m.value, 0);
    const cats = new Map<number, number>();
    inRange.forEach((e) => cats.set(e.categoryId, (cats.get(e.categoryId) ?? 0) + net(e)));
    const sorted = [...cats.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const catTotal = sorted.reduce((t, [, v]) => t + v, 0);
    const slices = sorted.slice(0, 5).map(([cid, v]) => ({ name: category(cid).name, icon: category(cid).icon, value: v }));
    const rest = sorted.slice(5).reduce((t, [, v]) => t + v, 0);
    if (rest > 0) slices.push({ name: 'Everything else', icon: category(sorted[5][0]).icon, value: rest });
    const people = members.map((p) => {
      let paid = 0, share = 0;
      inRange.forEach((e) => e.shares.forEach((s) => {
        if (s.profileId !== p.id) return;
        paid += e.isRefund ? -s.paid : s.paid; share += e.isRefund ? -s.owed : s.owed;
      }));
      return { id: p.id, name: p.id === me ? 'You' : p.name, paid: Math.max(0, paid), share: Math.max(0, share) };
    }).filter((p) => p.paid || p.share).sort((a, b) => b.share - a.share);
    const mine = people.find((p) => p.id === me);
    const biggest = [...inRange].filter((e) => !e.isRefund).sort((a, b) => b.cost - a.cost).slice(0, 5);
    const lastSpent = byMonth.map((m) => m.count > 0).lastIndexOf(true);
    return { lastSpent: lastSpent < 0 ? byMonth.length - 1 : lastSpent, byMonth, total, count: inRange.length, avg: Math.round(total / Math.max(1, span)),
      barAvg: Math.round(total / Math.max(1, byMonth.length)), unit, from, to, first, last, slices, catTotal, people, mine, biggest, otherCurrency, any: spend.length > 0 };
  }, [expenses, members, code, range, me, custom]);

  const sel = view.byMonth[picked ?? view.lastSpent];
  return (
    <Screen back title={title}>
      {!view.any ? <Panel><EmptyState title="No spending yet" body="Charts fill in as you add expenses." /></Panel> : (
        <>
          <Segmented value={range} onChange={(v) => {
            setRange(v); setPicked(null);
            if (v === 'custom' && !custom) setCustom({ from: view.first, to: view.last });
          }} options={[{ value: 'today', label: 'Today' }, { value: '3', label: '3 mo' }, { value: '6', label: '6 mo' }, { value: '12', label: '1 yr' }, { value: 'all', label: 'All' }, { value: 'custom', label: 'Custom' }]} />
          {range === 'custom' && custom ? (
            <View style={{ flexDirection: 'row', gap: space[2] }}>
              <View style={{ flex: 1 }}><Button label={`From ${longLabel(view.from)}`} variant="secondary" full icon={<CalendarRange size={16} color={c.text} />} onPress={() => setPickEnd('from')} /></View>
              <View style={{ flex: 1 }}><Button label={`To ${longLabel(view.to)}`} variant="secondary" full icon={<CalendarRange size={16} color={c.text} />} onPress={() => setPickEnd('to')} /></View>
            </View>
          ) : null}

          <Panel padded>
            <View style={{ paddingVertical: space[3], gap: space[1] }}>
              <Text variant="sm" tone="muted">{range === 'today' ? `${label} today` : view.from === view.to ? `${label}, ${longLabel(view.from)}` : `${label}, ${longLabel(view.from)} to ${longLabel(view.to)}`}</Text>
              <Text variant="display" numeric accessibilityRole="header">{short(view.total, code)}</Text>
              <Text variant="sm" tone="muted">{range === 'today'
                ? (view.count ? `${view.count} ${view.count === 1 ? 'expense' : 'expenses'} today` : 'Nothing spent today yet')
                : `${view.count} ${view.count === 1 ? 'expense' : 'expenses'} · about ${short(view.avg, code)} a month`}</Text>
            </View>
            {view.mine ? (
              <View style={{ flexDirection: 'row', gap: space[3], paddingBottom: space[3] }}>
                <Stat title="Your share" value={short(view.mine.share, code)} />
                <Stat title="You paid" value={short(view.mine.paid, code)} />
              </View>
            ) : null}
          </Panel>

          {range === 'today' ? null : <Panel padded>
            <SectionHeader title={view.unit === 'month' ? 'Month by month' : view.unit === 'quarter' ? 'Quarter by quarter' : 'Year by year'} />
            <MonthBars months={view.byMonth} avg={view.barAvg} unit={view.unit} code={code} selected={picked ?? view.lastSpent} onSelect={setPicked} />
            {sel ? (
              <View style={{ paddingVertical: space[3], gap: 2 }} accessibilityLiveRegion="polite">
                <Text variant="label">{`${sel.long}: ${formatMoney(sel.value, code)}`}</Text>
                <Text variant="sm" tone="muted">{sel.count ? `${sel.count} ${sel.count === 1 ? 'expense' : 'expenses'}${sel.top ? `, mostly ${sel.top}` : ''}` : 'Nothing spent'}</Text>
              </View>
            ) : null}
          </Panel>}

          {view.slices.length ? (
            <Panel padded>
              <SectionHeader title="Where it went" />
              <View style={{ alignItems: 'center', paddingVertical: space[3] }}>
                <Donut values={view.slices.map((s) => s.value)} colors={palette} track={c.surface2}>
                  <Text variant="xs" tone="muted">Total</Text>
                  <Text variant="lg" numeric>{short(view.catTotal, code)}</Text>
                </Donut>
              </View>
              <View style={{ gap: space[3], paddingBottom: space[3] }}>
                {view.slices.map((s, i) => {
                  const share = view.catTotal ? s.value / view.catTotal : 0;
                  const Icon = s.icon;
                  return (
                    <View key={s.name} style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }} accessible
                      accessibilityLabel={`${s.name} ${formatMoney(s.value, code)}, ${Math.round(share * 100)} percent`}>
                      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: palette[i % palette.length] }} />
                      <Icon size={18} color={c.text} />
                      <Text variant="label" style={{ flex: 1 }} numberOfLines={1}>{s.name}</Text>
                      <Text variant="label" numeric>{formatMoney(s.value, code)}</Text>
                      <Text variant="xs" tone="muted" style={{ width: 40, textAlign: 'right' }}>{`${Math.round(share * 100)}%`}</Text>
                    </View>
                  );
                })}
              </View>
            </Panel>
          ) : null}

          {view.people.length > 1 ? (
            <Panel padded>
              <SectionHeader title="Paid and share, per person" />
              <View style={{ flexDirection: 'row', gap: space[4], paddingBottom: space[2] }}>
                <Key color={c.accent} text="Paid" /><Key color={c.borderInput} text="Their share" />
              </View>
              <View style={{ gap: space[4], paddingVertical: space[2] }}>
                {(() => {
                  const max = Math.max(1, ...view.people.flatMap((p) => [p.paid, p.share]));
                  return view.people.map((p) => (
                    <View key={p.id} style={{ gap: space[1] }} accessible
                      accessibilityLabel={`${p.name} paid ${formatMoney(p.paid, code)}, share ${formatMoney(p.share, code)}`}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text variant="label">{p.name}</Text>
                        <Text variant="xs" tone="muted" numeric>{`${short(p.paid, code)} paid · ${short(p.share, code)} share`}</Text>
                      </View>
                      <Bar fraction={p.paid / max} color={c.accent} track={c.surface2} />
                      <Bar fraction={p.share / max} color={c.borderInput} track={c.surface2} />
                    </View>
                  ));
                })()}
              </View>
            </Panel>
          ) : null}

          {view.biggest.length ? (
            <Panel>
              <SectionHeader title="Biggest expenses" />
              {view.biggest.map((e, i) => {
                const Icon = category(e.categoryId).icon;
                return (
                  <Pressable key={e.id} onPress={() => router.push(`/expense/${e.id}`)} accessibilityRole="button"
                    accessibilityLabel={`${e.description}, ${formatMoney(e.cost, code)}`}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3] }}>
                    <Text variant="label" tone="muted" style={{ width: 16 }}>{String(i + 1)}</Text>
                    <Icon size={20} color={c.text} />
                    <View style={{ flex: 1 }}>
                      <Text variant="label" numberOfLines={1}>{e.description}</Text>
                      <Text variant="xs" tone="muted">{longLabel(e.date.slice(0, 7))}</Text>
                    </View>
                    <Text variant="label" numeric>{formatMoney(e.cost, code)}</Text>
                  </Pressable>
                );
              })}
            </Panel>
          ) : null}

          {view.otherCurrency ? (
            <Text variant="xs" tone="faint" align="center">{`Counts ${code} expenses only. ${view.otherCurrency} in other currencies ${view.otherCurrency === 1 ? 'is' : 'are'} left out.`}</Text>
          ) : null}
        </>
      )}
      <MonthSheet visible={!!pickEnd} title={pickEnd === 'from' ? 'From which month?' : 'To which month?'}
        value={pickEnd === 'from' ? view.from : view.to} onClose={() => setPickEnd(null)}
        onPick={(k) => { setCustom({ from: pickEnd === 'from' ? k : view.from, to: pickEnd === 'to' ? k : view.to }); setPicked(null); setPickEnd(null); }} />
    </Screen>
  );
}

/** Pick a month: a year with arrows, then its twelve months. */
function MonthSheet({ visible, title, value, onPick, onClose }: { visible: boolean; title: string; value: string; onPick: (k: string) => void; onClose: () => void }) {
  const { c } = useTheme();
  const [year, setYear] = useState(Number(value.slice(0, 4)));
  const [shownFor, setShownFor] = useState(value);
  if (shownFor !== value) { setShownFor(value); setYear(Number(value.slice(0, 4))); }
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconButton icon={ChevronLeft} label="Previous year" onPress={() => setYear((y) => y - 1)} />
        <Text variant="lg" numeric accessibilityLiveRegion="polite">{String(year)}</Text>
        <IconButton icon={ChevronRight} label="Next year" onPress={() => setYear((y) => y + 1)} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        {MONTHS.map((m, i) => {
          const k = `${year}-${String(i + 1).padStart(2, '0')}`;
          const on = k === value;
          return (
            <Pressable key={k} onPress={() => onPick(k)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${m} ${year}`}
              style={{ width: '31%', flexGrow: 1, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
                backgroundColor: on ? c.accent : c.surface2 }}>
              <Text variant="label" tone={on ? 'onAccent' : 'default'}>{m}</Text>
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

function topCategory(ex: Expense[]) {
  const m = new Map<number, number>();
  ex.forEach((e) => m.set(e.categoryId, (m.get(e.categoryId) ?? 0) + net(e)));
  const best = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] > 0 ? category(best[0]).name.toLowerCase() : '';
}

function Stat({ title, value }: { title: string; value: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.surface2, borderRadius: radius.md, padding: space[3], gap: 2 }}>
      <Text variant="xs" tone="muted">{title}</Text>
      <Text variant="label" numeric>{value}</Text>
    </View>
  );
}

function Key({ color, text }: { color: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      <Text variant="xs" tone="muted">{text}</Text>
    </View>
  );
}

function Bar({ fraction, color, track }: { fraction: number; color: string; track: string }) {
  return (
    <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: track }}>
      <View style={{ height: 8, width: `${fraction > 0 ? Math.max(2, fraction * 100) : 0}%`, borderRadius: radius.pill, backgroundColor: color }} />
    </View>
  );
}

// Tap a month to see its total. The dashed line is the monthly average.
function MonthBars({ months, avg, unit, code, selected, onSelect }: {
  months: { key: string; short: string; long: string; value: number }[]; avg: number; unit: Unit; code: string; selected: number; onSelect: (i: number) => void;
}) {
  const { c } = useTheme();
  const H = 140;
  const max = Math.max(1, ...months.map((m) => m.value), avg);
  const dense = months.length > 12;
  return (
    <View style={{ paddingTop: space[3] }}>
      <View style={{ height: H, flexDirection: 'row', alignItems: 'flex-end', gap: dense ? 2 : space[2] }}>
        {avg > 0 ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: (avg / max) * H, borderTopWidth: 1, borderStyle: 'dashed', borderColor: c.textMuted }} />
        ) : null}
        {months.map((m, i) => {
          const on = i === selected;
          return (
            <Pressable key={m.key} onPress={() => onSelect(i)} accessibilityRole="button" accessibilityState={{ selected: on }}
              accessibilityLabel={`${m.long} ${formatMoney(m.value, code)}`}
              style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
              <View style={{ height: Math.max(3, (m.value / max) * H), borderRadius: radius.sm, backgroundColor: on ? c.accent : c.borderInput, opacity: on ? 1 : 0.45 }} />
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: dense ? 2 : space[2], paddingTop: space[1] }}>
        {months.map((m, i) => (
          <Text key={m.key} variant="xs" tone={i === selected ? 'default' : 'muted'} align="center" style={{ flex: 1 }} numberOfLines={1}>
            {dense && i % 3 !== 0 && i !== selected ? '' : m.short}
          </Text>
        ))}
      </View>
      {avg > 0 ? <Text variant="xs" tone="muted" style={{ paddingTop: space[1] }}>{`Dashed line: average per ${unit}, ${short(avg, code)}`}</Text> : null}
    </View>
  );
}

function Donut({ values, colors, track, children }: { values: number[]; colors: string[]; track: string; children: React.ReactNode }) {
  const size = 210, stroke = 24, r = (size - stroke) / 2, len = 2 * Math.PI * r;
  const total = values.reduce((a, b) => a + b, 0) || 1;
  const gap = values.length > 1 ? 3 : 0;
  const segs = values.map((v) => (v / total) * len);
  const starts = segs.map((_, i) => segs.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        {segs.map((seg, i) => {
          const dash = Math.max(0, seg - gap);
          return <Circle key={i} cx={size / 2} cy={size / 2} r={r} stroke={colors[i % colors.length]} strokeWidth={stroke} fill="none"
            strokeDasharray={`${dash} ${len - dash}`} strokeDashoffset={-starts[i]} />;
        })}
      </Svg>
      {children}
    </View>
  );
}
