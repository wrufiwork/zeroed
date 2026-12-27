// Keeps the home-screen widget in step with the app: whenever the overall
// balance changes (a new expense, a payment, a sync), the summary file is
// rewritten and Android is asked to redraw any widget on the home screen.
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { useOverall } from '@/data/hooks';
import { formatMoney } from '@/lib/money';
import { BalanceWidget, WIDGET_NAME, type WidgetSummary } from './BalanceWidget';
import { writeSummary } from './summary.native';

export function showOnWidget(summary: WidgetSummary) {
  if (Platform.OS !== 'android') return;
  writeSummary(summary);
  requestWidgetUpdate({ widgetName: WIDGET_NAME, renderWidget: () => <BalanceWidget summary={summary} /> }).catch(() => {});
}

/** For sign-out: the widget stops showing the last person's balance. */
export const clearWidget = () => showOnWidget({ signedIn: false, title: '', amount: '', tone: 'even', owe: '', owed: '' });

export function useWidgetSync() {
  const { net, owe, owed } = useOverall();
  const key = JSON.stringify([net, owe, owed]);
  useEffect(() => {
    const t = setTimeout(() => {
      const top = net[0];
      const more = (list: typeof net) => (list.length > 1 ? ` +${list.length - 1}` : '');
      showOnWidget({
        signedIn: true,
        title: !top ? 'All settled up' : top.amount > 0 ? 'Overall, you are owed' : 'Overall, you owe',
        amount: top ? `${formatMoney(Math.abs(top.amount), top.currency)}${more(net)}` : '',
        tone: !top ? 'even' : top.amount > 0 ? 'owed' : 'owe',
        owe: owe[0] ? `You owe ${formatMoney(owe[0].amount, owe[0].currency)}${more(owe)}` : 'You owe nothing',
        owed: owed[0] ? `Owed to you ${formatMoney(owed[0].amount, owed[0].currency)}${more(owed)}` : 'Nothing owed to you',
      });
    }, 1500); // after a burst of changes settles
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
