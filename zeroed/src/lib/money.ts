import { CURRENCY_LIST } from './currencies';

// Money is integer minor units plus a currency code, everywhere.
// allocate() must match allocate() in replica/schema.sql exactly, so the
// phone and the server always agree on who gets the odd cent.

export type Currency = { code: string; symbol: string; decimals: number; name?: string };

/** Every currency in use (src/lib/currencies.ts, generated). Shown, not converted. */
export const CURRENCIES: Record<string, Currency> = Object.fromEntries(CURRENCY_LIST.map((c) => [c.code, c]));

export function currency(code: string): Currency {
  return CURRENCIES[code] ?? { code, symbol: code, decimals: 2 };
}

/** Largest remainder split. Ties go to the earlier position; callers sort people by id. */
export function allocate(total: number, weights: number[]): number[] {
  if (!Number.isInteger(total) || total < 0) throw new Error('total must be a whole number of minor units');
  const sum = weights.reduce((s, w) => s + w, 0);
  if (weights.length === 0) return [];
  if (sum <= 0) throw new Error('weights must add up to more than zero');
  const exact = weights.map((w) => (total * w) / sum);
  const out = exact.map(Math.floor);
  const rem = exact.map((x, i) => x - out[i]);
  let left = total - out.reduce((s, x) => s + x, 0);
  while (left > 0) {
    let best = 0;
    for (let i = 1; i < rem.length; i++) if (rem[i] > rem[best]) best = i;
    out[best] += 1;
    rem[best] = -1;
    left -= 1;
  }
  return out;
}

/** 123456 PKR -> "Rs 1,234.56". Always positive; the sign is said in words by the UI. */
/**
 * 123456 minor units with 2 decimals -> "1,234.56". Plain string work, same
 * result as toLocaleString('en-US') but without the locale library, which is
 * slow on Android's Hermes engine and this runs for every amount on screen.
 */
function groupDigits(units: number, decimals: number): string {
  const s = String(units).padStart(decimals + 1, '0');
  const whole = s.slice(0, s.length - decimals);
  const frac = decimals ? `.${s.slice(-decimals)}` : '';
  let out = '';
  for (let i = whole.length; i > 0; i -= 3) out = whole.slice(Math.max(0, i - 3), i) + (out ? `,${out}` : '');
  return out + frac;
}

export function formatMoney(minor: number, code: string, opts: { symbol?: boolean } = {}): string {
  const c = currency(code);
  const n = groupDigits(Math.abs(Math.round(minor)), c.decimals);
  return opts.symbol === false ? n : `${c.symbol} ${n}`;
}

/** "1,234.5" typed by a person -> 123450 minor units, or null if it is not a valid amount. */
export function parseAmount(text: string, code: string): number | null {
  const c = currency(code);
  const clean = text.replace(/[,\s]/g, '');
  const re = c.decimals === 0 ? /^\d+$/ : new RegExp(`^\\d+(\\.\\d{0,${c.decimals}})?$`);
  if (!re.test(clean)) return null;
  const [whole, frac = ''] = clean.split('.');
  return Number(whole) * 10 ** c.decimals + Number((frac + '000').slice(0, c.decimals) || 0);
}
