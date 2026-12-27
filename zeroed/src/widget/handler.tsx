// Runs when Android asks for the widget picture (added, resized, every 30 min),
// even while the app is closed. It only reads the summary file.
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { BalanceWidget } from './BalanceWidget';
import { readSummary } from './summary.native';

export async function widgetTaskHandler({ widgetAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED' || widgetAction === 'WIDGET_CLICK') return;
  renderWidget(<BalanceWidget summary={readSummary()} />);
}
