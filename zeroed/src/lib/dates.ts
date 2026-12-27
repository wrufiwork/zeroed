const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-10-11" -> local Date at midnight (no time zone shift). */
export function parseDay(d: string): Date {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day);
}

export const monthTitle = (d: string) => { const x = parseDay(d); return `${MONTHS[x.getMonth()]} ${x.getFullYear()}`; };

export function dayLabel(d: string): string {
  const x = parseDay(d);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - x.getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return `${x.getDate()} ${MONTHS[x.getMonth()].slice(0, 3)}${x.getFullYear() !== today.getFullYear() ? ` ${x.getFullYear()}` : ''}`;
}

export function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 172800) return 'yesterday';
  if (s < 604800) return `${Math.floor(s / 86400)} days ago`;
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

/** Group items by month title, keeping order. */
export function byMonth<T>(items: T[], date: (t: T) => string): { title: string; items: T[] }[] {
  const out: { title: string; items: T[] }[] = [];
  for (const it of items) {
    const t = monthTitle(date(it));
    if (out.at(-1)?.title === t) out.at(-1)!.items.push(it);
    else out.push({ title: t, items: [it] });
  }
  return out;
}
