// Daily (pg_cron, service key only): USD-based rates from ExchangeRate-API's
// open endpoint into exchange_rates, for the currencies zeroed knows.
// Their terms ask for attribution in the app: "Rates by exchangerate-api.com".
import { admin, isService, json } from '../_shared/util.ts';

Deno.serve(async (req) => {
  if (!isService(req)) return json({ error: 'forbidden' }, 403);
  const res = await fetch('https://open.er-api.com/v6/latest/USD');
  if (!res.ok) return json({ error: `rates ${res.status}` }, 502);
  const data = await res.json() as { result: string; rates: Record<string, number> };
  if (data.result !== 'success') return json({ error: 'rates not available' }, 502);
  const db = admin();
  const { data: codes } = await db.from('currencies').select('code');
  const now = new Date().toISOString();
  const rows = (codes ?? []).filter((c) => data.rates[c.code]).map((c) => ({ base: 'USD', quote: c.code, rate: data.rates[c.code], fetched_at: now }));
  const { error } = await db.from('exchange_rates').upsert(rows, { onConflict: 'base,quote' });
  if (error) return json({ error: error.message }, 500);
  return json({ updated: rows.length });
});
