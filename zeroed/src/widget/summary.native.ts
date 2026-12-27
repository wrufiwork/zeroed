// The widget's own tiny file: what to show, already worded and formatted.
import { File, Paths } from 'expo-file-system';
import type { WidgetSummary } from './BalanceWidget';

const file = () => new File(Paths.document, 'zeroed-widget.json');

export function readSummary(): WidgetSummary | null {
  try {
    const f = file();
    return f.exists ? (JSON.parse(f.textSync()) as WidgetSummary) : null;
  } catch { return null; }
}

export function writeSummary(s: WidgetSummary) {
  try {
    const f = file();
    if (!f.exists) f.create();
    f.write(JSON.stringify(s));
  } catch { /* the widget keeps its last picture */ }
}
