// The home-screen widget (Android): your overall balance, like the card at the
// top of Home. Tapping it opens the app. It draws from a small summary the app
// writes whenever balances change (see summary.native.ts), so it never needs
// the network or the full data.
import { FlexWidget, TextWidget } from 'react-native-android-widget';

export type WidgetSummary = {
  signedIn: boolean;
  title: string;      // "You are owed", "You owe", "All settled up"
  amount: string;     // "Rs 44,583.33", or "" when settled
  tone: 'owed' | 'owe' | 'even';
  owe: string;        // "You owe Rs 12,250.00"
  owed: string;       // "Owed to you Rs 56,833.33"
};

export const WIDGET_NAME = 'Balance';

const INK = '#0B0B0F';
const PAPER = '#F5F4EF';
const FAINT = '#A1A1AA';
// Brighter than the in-app greens and oranges so they read on the dark card.
const TONE = { owed: '#4ADE80', owe: '#FB923C', even: PAPER } as const;

export function BalanceWidget({ summary }: { summary: WidgetSummary | null }) {
  const s = summary;
  return (
    <FlexWidget clickAction="OPEN_APP"
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: INK, borderRadius: 22, padding: 14, flexDirection: 'column', justifyContent: 'space-between' }}>
      <TextWidget text="zeroed" style={{ fontSize: 12, color: FAINT, fontWeight: '700' }} />
      {!s || !s.signedIn ? (
        <TextWidget text="Open zeroed to see your balance" maxLines={2} style={{ fontSize: 15, color: PAPER, fontWeight: '600' }} />
      ) : (
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget text={s.title} style={{ fontSize: 13, color: FAINT }} />
          {s.amount ? <TextWidget text={s.amount} maxLines={1} truncate="END" style={{ fontSize: 26, color: TONE[s.tone], fontWeight: '800' }} /> : null}
        </FlexWidget>
      )}
      {s && s.signedIn && s.amount ? (
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget text={s.owe} maxLines={1} truncate="END" style={{ fontSize: 11, color: FAINT }} />
          <TextWidget text={s.owed} maxLines={1} truncate="END" style={{ fontSize: 11, color: FAINT }} />
        </FlexWidget>
      ) : <TextWidget text=" " style={{ fontSize: 11 }} />}
    </FlexWidget>
  );
}
