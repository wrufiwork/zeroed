// Exchange rates for converting one expense or one settle-up (fixes.md #3).
// Source: ExchangeRate-API's open endpoint, which asks for the attribution in
// RATES_CREDIT wherever converted numbers are shown. Online, the server copies
// them daily into exchange_rates when supabase/optional/notify.sql is applied;
// otherwise (the $0 plan, and offline demo mode) the app asks the source directly.
import { getState, update, type Rates } from '@/data/store';
import { supabase } from '@/data/remote/client';
export { convert, rateLabel, RATES_CREDIT } from './fx';

const MAX_AGE = 12 * 3600 * 1000;

/** Cached rates, refreshed when older than 12 hours. Returns null when none can be had. */
export async function loadRates(): Promise<Rates | null> {
  const cached = getState().rates;
  if (cached && Date.now() - new Date(cached.fetchedAt).getTime() < MAX_AGE) return cached;
  try {
    let next: Rates | null = null;
    if (supabase) {
      const { data, error } = await supabase.from('exchange_rates').select('quote, rate, fetched_at').eq('base', 'USD');
      if (error) throw error;
      if (data?.length) next = { base: 'USD', rates: Object.fromEntries(data.map((d) => [d.quote, Number(d.rate)])), fetchedAt: data[0].fetched_at };
    }
    if (!next) {
      // $0 plan: no server rate job, so ask the source directly.
      const res = await fetch('https://open.er-api.com/v6/latest/USD');
      const json = await res.json() as { result: string; rates: Record<string, number>; time_last_update_unix: number };
      if (json.result === 'success') next = { base: 'USD', rates: json.rates, fetchedAt: new Date(json.time_last_update_unix * 1000).toISOString() };
    }
    if (next) update((s) => ({ ...s, rates: next! }));
    return next ?? cached ?? null;
  } catch {
    return cached ?? null; // offline: use what we have, even if old
  }
}
