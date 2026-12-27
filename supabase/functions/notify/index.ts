// Called by the t_notify trigger for every new activity event (service key only).
// Sends a push (Expo) and an email (Resend) to everyone in the audience except
// the person who did it, by their preferences. Idempotent: notification_log.
import { admin, emailHtml, env, isService, json, sendEmail } from '../_shared/util.ts';

type Activity = { id: number; actor_id: string | null; type: string; group_id: string | null; expense_id: string | null; audience: string[]; payload: Record<string, unknown> };

// Which preference key each event type falls under.
const KIND: Record<string, string> = {
  expense_added: 'expense_added', expense_updated: 'expense_added', expense_deleted: 'expense_added', expense_restored: 'expense_added',
  payment_added: 'payment', comment_added: 'comment', member_added: 'group', member_removed: 'group', group_created: 'group',
  group_updated: 'group', group_deleted: 'group', group_restored: 'group', simplify_changed: 'group',
};

const DECIMALS: Record<string, number> = { JPY: 0, KWD: 3 };
const money = (minor: unknown, code: unknown) => {
  if (typeof minor !== 'number') return '';
  const d = DECIMALS[String(code)] ?? 2;
  return `${String(code ?? '')} ${(minor / 10 ** d).toFixed(d)}`;
};

function message(a: Activity, actor: string, group: string | null) {
  const d = String(a.payload.description ?? '');
  const where = group ? ` in ${group}` : '';
  switch (a.type) {
    case 'expense_added': return a.payload.recurring ? `Repeating bill ${d} was added${where}` : `${actor} added ${d} (${money(a.payload.cost, a.payload.currency)})${where}`;
    case 'expense_updated': return `${actor} edited ${d}${where}`;
    case 'expense_deleted': return `${actor} deleted ${d}${where}`;
    case 'payment_added': return `${actor} recorded a payment of ${money(a.payload.cost, a.payload.currency)}${where}`;
    case 'comment_added': return `${actor} commented on ${d}: ${String(a.payload.body ?? '')}`;
    case 'member_added': return `${actor} added ${String(a.payload.name ?? 'someone')}${where}`;
    case 'group_created': return `${actor} added you to ${String(a.payload.name ?? 'a group')}`;
    default: return `${actor} made a change${where}`;
  }
}

Deno.serve(async (req) => {
  if (!isService(req)) return json({ error: 'forbidden' }, 403);
  const { record: a } = (await req.json()) as { record: Activity };
  const db = admin();
  // Claim this event first; a duplicate delivery stops here.
  const { error: dup } = await db.from('notification_log').insert({ activity_id: a.id });
  if (dup) return json({ skipped: 'already sent' });

  const kind = KIND[a.type];
  if (!kind) return json({ skipped: 'not notified' });
  const ids = a.audience.filter((x) => x !== a.actor_id);
  if (!ids.length) return json({ sent: 0 });
  const [{ data: people }, { data: actor }, { data: group }, { data: devices }] = await Promise.all([
    db.from('profiles').select('id, name, email, status, notify_email, notify_push').in('id', ids),
    a.actor_id ? db.from('profiles').select('name').eq('id', a.actor_id).single() : Promise.resolve({ data: null }),
    a.group_id ? db.from('groups').select('name').eq('id', a.group_id).single() : Promise.resolve({ data: null }),
    db.from('devices').select('profile_id, push_token').in('profile_id', ids),
  ]);
  const text = message(a, actor?.name?.split(' ')[0] ?? 'zeroed', group?.name ?? null);
  const url = `${env('APP_URL')}/${a.expense_id ? `expense/${a.expense_id}` : a.group_id ? `groups/${a.group_id}` : 'activity'}`;
  const active = (people ?? []).filter((p) => p.status === 'active');

  const pushes = (devices ?? []).filter((d) => active.find((p) => p.id === d.profile_id)?.notify_push?.[kind] !== false)
    .map((d) => ({ to: d.push_token, title: 'zeroed', body: text, data: { url } }));
  if (pushes.length) {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(Deno.env.get('EXPO_ACCESS_TOKEN') ? { Authorization: `Bearer ${Deno.env.get('EXPO_ACCESS_TOKEN')}` } : {}) },
      body: JSON.stringify(pushes),
    });
  }
  let emails = 0;
  for (const p of active.filter((x) => x.email && x.notify_email?.[kind] !== false)) {
    await sendEmail(p.email!, text.slice(0, 120), `${text}\n\n${url}`, emailHtml(text, 'Open zeroed to see the details and your balance.', { label: 'Open zeroed', url }));
    emails += 1;
  }
  return json({ pushes: pushes.length, emails });
});
