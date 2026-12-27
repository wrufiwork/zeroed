// Pure currency conversion, no storage or network: used by the app and by tests.
import type { Rates } from '@/data/store';
import { currency } from './money';

export const RATES_CREDIT = 'Rates by exchangerate-api.com';

/** Convert minor units between currencies through USD, rounded to the target's minor unit. */
export function convert(minor: number, from: string, to: string, r: Rates): number | null {
  if (from === to) return minor;
  const a = r.rates[from]; const b = r.rates[to];
  if (!a || !b) return null;
  const major = minor / 10 ** currency(from).decimals;
  return Math.round((major / a) * b * 10 ** currency(to).decimals);
}

/** "1 USD = 278.40 PKR" */
export function rateLabel(from: string, to: string, r: Rates): string | null {
  const a = r.rates[from]; const b = r.rates[to];
  if (!a || !b) return null;
  const x = b / a;
  return `1 ${from} = ${x >= 100 ? x.toFixed(2) : x.toPrecision(4)} ${to}`;
}
