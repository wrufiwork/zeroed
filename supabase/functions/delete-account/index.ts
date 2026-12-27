// Deletes the caller's account for real: scrubs the profile to "Deleted user"
// (amounts stay so friends' balances still add up), deletes their devices,
// then removes the login itself. Self-contained so it can be pasted into the
// dashboard editor as well as deployed with the CLI.
import { createClient } from 'npm:@supabase/supabase-js@2.117.3';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'use POST' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!;
  // The caller, from their own token: RLS and me() apply.
  const me = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const { data: { user } } = await me.auth.getUser();
  if (!user) return json({ error: 'sign in first' }, 401);

  const { data: profileId } = await me.rpc('me');
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  if (profileId) {
    await admin.from('devices').delete().eq('profile_id', profileId);
    const { error } = await me.rpc('scrub_profile');
    if (error) return json({ error: error.message }, 500);
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return json({ error: error.message }, 500);
  return json({ deleted: true });
});
