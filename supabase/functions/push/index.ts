// Sends phone notifications for the important feed lines only: an expense you
// are part of (added, edited, deleted, or commented on), a payment to or from
// you, being added to a group, friend requests, and payment reminders. Called by the t_push_activity trigger with { id }.
// No secret needed: it only acts on a real, recent, not yet pushed line, and
// marks it pushed first, so calling it by hand cannot fake or repeat anything.
import { createClient } from 'npm:@supabase/supabase-js@2.117.3';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const ok = (status = 200) => new Response(null, { status });

type Event = { id: number; actor_id: string | null; type: string; group_id: string | null; expense_id: string | null; audience: string[]; payload: Record<string, unknown> };

function money(minor: number, symbol: string, decimals: number) {
  const s = String(Math.abs(Math.round(minor))).padStart(decimals + 1, '0');
  const whole = s.slice(0, s.length - decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${symbol} ${whole}${decimals ? `.${s.slice(-decimals)}` : ''}`;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return ok(405);
  const { id } = await req.json().catch(() => ({}));
  if (!id) return ok(400);
  // Claim the line: only once, and only if it is fresh.
  const since = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  const { data: claimed } = await db.from('activity_events').update({ pushed_at: new Date().toISOString() })
    .eq('id', id).is('pushed_at', null).gte('created_at', since).select('*');
  const ev = claimed?.[0] as Event | undefined;
  if (!ev) return ok(204);

  const actor = ev.actor_id ? (await db.from('profiles').select('name').eq('id', ev.actor_id).maybeSingle()).data?.name ?? 'Someone' : 'zeroed';
  const first = String(actor).split(' ')[0];
  const group = ev.group_id ? (await db.from('groups').select('name').eq('id', ev.group_id).maybeSingle()).data?.name : null;

  // Who hears about it, and what each of them reads.
  const messages = new Map<string, { title: string; body: string; url: string }>();
  if ((ev.type === 'expense_added' || ev.type === 'payment_added') && ev.expense_id) {
    const { data: e } = await db.from('expenses').select('description, cost, currency, is_payment, expense_shares(profile_id, paid, owed)').eq('id', ev.expense_id).maybeSingle();
    if (e) {
      const { data: cur } = await db.from('currencies').select('symbol, decimals').eq('code', e.currency).maybeSingle();
      const fmt = (v: number) => money(v, cur?.symbol ?? e.currency, cur?.decimals ?? 2);
      for (const sh of (e.expense_shares ?? []) as { profile_id: string; paid: number; owed: number }[]) {
        if (sh.profile_id === ev.actor_id || (sh.paid === 0 && sh.owed === 0)) continue;
        if (e.is_payment) {
          messages.set(sh.profile_id, {
            title: 'Payment recorded',
            body: sh.owed > 0 ? `${first} paid you ${fmt(e.cost)}` : `${first} recorded that you paid ${fmt(e.cost)}`,
            url: `/expense/${ev.expense_id}`,
          });
        } else {
          const net = sh.paid - sh.owed;
          messages.set(sh.profile_id, {
            title: group ? `${e.description} in ${group}` : e.description,
            body: `${first} added an expense of ${fmt(e.cost)}. ${net < 0 ? `Your share: ${fmt(-net)}` : net > 0 ? `You get back ${fmt(net)}` : 'You are not part of the cost'}`,
            url: `/expense/${ev.expense_id}`,
          });
        }
      }
    }
  } else if ((ev.type === 'expense_updated' || ev.type === 'expense_deleted' || ev.type === 'comment_added') && ev.expense_id) {
    // Only the people in the expense (who paid or have a share) hear about changes to it.
    const { data: e } = await db.from('expenses').select('description, is_payment, expense_shares(profile_id, paid, owed)').eq('id', ev.expense_id).maybeSingle();
    if (e) {
      const what = e.is_payment ? 'a payment' : String(e.description);
      const title = ev.type === 'expense_updated' ? (e.is_payment ? 'Payment edited' : 'Expense edited')
        : ev.type === 'expense_deleted' ? (e.is_payment ? 'Payment deleted' : 'Expense deleted') : `Comment on ${what}`;
      const body = ev.type === 'expense_updated' ? `${first} edited ${what}${group ? ` in ${group}` : ''}`
        : ev.type === 'expense_deleted' ? `${first} deleted ${what}${group ? ` in ${group}` : ''}`
        : `${first}: ${String(ev.payload?.body ?? '')}`;
      for (const sh of (e.expense_shares ?? []) as { profile_id: string; paid: number; owed: number }[]) {
        if (sh.profile_id === ev.actor_id || (sh.paid === 0 && sh.owed === 0)) continue;
        messages.set(sh.profile_id, { title, body, url: `/expense/${ev.expense_id}` });
      }
    }
  } else if (ev.type === 'member_added') {
    const who = String(ev.payload?.profile_id ?? '');
    if (who && who !== ev.actor_id) messages.set(who, { title: 'Added to a group', body: `${first} added you to ${group ?? 'a group'}`, url: `/groups/${ev.group_id}` });
  } else if (ev.type === 'group_created') {
    for (const p of ev.audience) if (p !== ev.actor_id) messages.set(p, { title: 'Added to a group', body: `${first} added you to ${group ?? ev.payload?.name ?? 'a group'}`, url: `/groups/${ev.group_id}` });
  } else if (ev.type === 'friend_requested') {
    for (const p of ev.audience) if (p !== ev.actor_id) messages.set(p, { title: 'Friend request', body: `${actor} wants to be friends on zeroed`, url: '/friends' });
  } else if (ev.type === 'payment_reminder') {
    for (const p of ev.audience) if (p !== ev.actor_id) messages.set(p, { title: `Reminder from ${first}`, body: String(ev.payload?.message ?? 'You have a payment to settle'), url: ev.actor_id ? `/friends/${ev.actor_id}` : '/friends' });
  } else if (ev.type === 'friend_added') {
    for (const p of ev.audience) if (p !== ev.actor_id) messages.set(p, { title: 'New friend', body: `You and ${first} are now friends`, url: '/friends' });
  }
  if (!messages.size) return ok(204);

  // Nobody hears from someone they blocked.
  if (ev.actor_id) {
    const { data: blockers } = await db.from('blocks').select('blocker').eq('blocked', ev.actor_id).in('blocker', [...messages.keys()]);
    for (const b of blockers ?? []) messages.delete(b.blocker);
  }
  const { data: devices } = await db.from('devices').select('push_token, profile_id').in('profile_id', [...messages.keys()]);
  const out = (devices ?? []).map((d) => ({ to: d.push_token, sound: 'default', priority: 'high', channelId: 'default', ...messages.get(d.profile_id)!, data: { url: messages.get(d.profile_id)!.url } }));
  if (!out.length) return ok(204);

  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(out),
  });
  // Forget phones that no longer exist (app removed).
  const tickets = (await res.json().catch(() => ({})))?.data ?? [];
  const dead = out.filter((_, i) => tickets[i]?.details?.error === 'DeviceNotRegistered').map((m) => m.to);
  if (dead.length) await db.from('devices').delete().in('push_token', dead);
  return ok(200);
});
