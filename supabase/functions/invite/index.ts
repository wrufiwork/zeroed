// The app calls this after adding someone by email. Sends them an invite.
// Only for people the caller can see, max 20 invites per sender per day.
import { admin, asCaller, cors, emailHtml, env, json, sendEmail } from '../_shared/util.ts';

const LIMIT = 20;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const me = asCaller(req);
  const body = await req.json().catch(() => ({}));
  const personId = typeof body.person_id === 'string' ? body.person_id : '';
  const groupId = typeof body.group_id === 'string' ? body.group_id : null;
  if (!/^[0-9a-f-]{36}$/.test(personId) || (groupId && !/^[0-9a-f-]{36}$/.test(groupId))) return json({ error: 'bad input' }, 400);

  const { data: myId } = await me.rpc('me');
  if (!myId) return json({ error: 'sign in first' }, 401);
  // RLS: these only come back if the caller is allowed to see them.
  const { data: person } = await me.from('profiles').select('id, name, email, status').eq('id', personId).single();
  if (!person?.email || person.status !== 'invited') return json({ skipped: 'nothing to send' });
  let group: { name: string; invite_token: string } | null = null;
  if (groupId) {
    const { data } = await me.from('groups').select('name, invite_token').eq('id', groupId).single();
    if (!data) return json({ error: 'not found' }, 404);
    group = data;
  }

  const db = admin();
  const since = new Date(Date.now() - 86400000).toISOString();
  const { count } = await db.from('invite_log').select('id', { count: 'exact', head: true }).eq('sender', myId).gte('sent_at', since);
  if ((count ?? 0) >= LIMIT) return json({ error: 'too many invites today, try tomorrow' }, 429);
  const { data: sender } = await db.from('profiles').select('name').eq('id', myId).single();

  const who = sender?.name ?? 'A friend';
  const url = group ? `${env('APP_URL')}/join/${group.invite_token}` : env('APP_URL');
  const title = group ? `${who} added you to ${group.name}` : `${who} is sharing costs with you`;
  await sendEmail(person.email, title, `${title} on zeroed, the free way to split costs.\n\n${url}`,
    emailHtml(title, 'zeroed keeps track of who owes who. It is free, with no ads and no limits. Sign up with this email to see what has been shared.', { label: group ? 'Join the group' : 'Open zeroed', url }));
  await db.from('invite_log').insert({ sender: myId, email: person.email });
  return json({ sent: true });
});
