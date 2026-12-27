// Shared helpers for zeroed's Edge Functions (Deno).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.117.3';

export const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new Error(`missing env ${k}`);
  return v;
};

export const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('APP_URL') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** Service-role client: bypasses RLS. Server only. */
export const admin = (): SupabaseClient => createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

/** Client acting as the caller, from their JWT. RLS applies. */
export function asCaller(req: Request): SupabaseClient {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
}

/** True when the request carries the service role key (database triggers and cron). */
export function isService(req: Request) {
  return req.headers.get('Authorization') === `Bearer ${env('SUPABASE_SERVICE_ROLE_KEY')}`;
}

export async function sendEmail(to: string, subject: string, text: string, html: string) {
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) return { skipped: 'no RESEND_API_KEY' };
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env('EMAIL_FROM'), to, subject, text, html }),
  });
  if (!res.ok) throw new Error(`resend ${res.status}: ${await res.text()}`);
  return res.json();
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Plain, branded email body. Our words, no tracking pixels. */
export function emailHtml(title: string, body: string, cta?: { label: string; url: string }) {
  return `<!doctype html><html><body style="margin:0;background:#F5F4EF;font-family:Inter,Arial,sans-serif;color:#0B0B0F">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<p style="font-weight:800;font-size:22px;margin:0 0 24px">zeroed</p>
<h1 style="font-size:24px;line-height:1.25;margin:0 0 12px">${escapeHtml(title)}</h1>
<p style="font-size:16px;line-height:1.5;color:#5C5B63;margin:0 0 24px">${escapeHtml(body)}</p>
${cta ? `<a href="${escapeHtml(cta.url)}" style="display:inline-block;background:#2B4BFF;color:#fff;text-decoration:none;font-weight:700;padding:14px 24px;border-radius:999px">${escapeHtml(cta.label)}</a>` : ''}
<p style="font-size:12px;color:#8A8991;margin:32px 0 0">zeroed is free, with no ads. You can turn these emails off in the app under Account.</p>
</div></body></html>`;
}
