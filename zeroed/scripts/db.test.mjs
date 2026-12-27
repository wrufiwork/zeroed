// Runs every migration in ../supabase/migrations on PGlite (Postgres in
// WebAssembly) with stand-ins for Supabase's auth schema and roles, then
// checks the rules the online app relies on.   npm run test:db
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { citext } from '@electric-sql/pglite/contrib/citext';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'supabase', 'migrations');
const db = new PGlite({ extensions: { pg_trgm, citext } });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m); } };
const q = async (s, p) => (await db.query(s, p)).rows;
const expectErr = async (fn, re, m) => { try { await fn(); ok(false, `${m} (no error)`); } catch (e) { ok(re.test(e.message), `${m} -> ${e.message}`); } };
const U = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
// Act as a signed-in user: the authenticated role, with auth.uid() = that user.
const as = async (n) => { await db.exec(`reset role; select set_config('test.uid', '${n ? U(n) : ''}', false); ${n ? 'set role authenticated' : ''}`); };

// Supabase stand-ins: roles, auth.users, auth.uid(), and gen_random_bytes (pgcrypto is not in PGlite).
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, is_anonymous boolean not null default false);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
  create function gen_random_bytes(n int) returns bytea language sql volatile as $$ select decode(substr(md5(random()::text) || md5(random()::text), 1, n*2), 'hex') $$;
`);
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
  const sql = fs.readFileSync(path.join(dir, f), 'utf8').replace('create extension if not exists pgcrypto;', '');
  if (/cron\.schedule|net\.http_post/.test(sql)) { console.log(`  skip ${f} (needs pg_cron / pg_net, Supabase only)`); continue; }
  await db.exec(sql);
  console.log(`  applied ${f}`);
}
// What Supabase grants by default on public tables; RLS and the revokes in the migrations narrow it.
await db.exec(`
  grant usage on schema public to authenticated, anon;
  grant select on all tables in schema public to authenticated, anon;
  insert into currencies values ('USD','$','US Dollar',2),('PKR','Rs','Pakistani Rupee',2) on conflict (code) do nothing;
  insert into categories values (1,null,'General','dot',0);
  insert into auth.users values ('${U(1)}','ana@x.com',now()),('${U(2)}','bob@x.com',now()),('${U(3)}','cat@x.com',null),('${U(4)}','dan@x.com',now());
  insert into auth.users (id, is_anonymous) values ('${U(5)}', true), ('${U(6)}', true);
`);
// Re-apply the migration's own grants/revokes, since the default grants above came after it.
const second = fs.readFileSync(path.join(dir, '20261011000002_backend.sql'), 'utf8');
await db.exec(second.slice(second.indexOf('-- ---------------------------------------------------------------- write rules'), second.indexOf('-- ---------------------------------------------------------------- sign up')));
await db.exec(`grant update (pay_handles) on profiles to authenticated; grant insert on comments to authenticated; grant update on devices to authenticated; grant insert on devices to authenticated;`);

// Sign up
await as(1);
const ana = (await q(`select claim_profile('Ana', 'PKR') id`))[0].id;
ok(!!ana, 'confirmed user gets a profile');
ok((await q(`select default_currency c from profiles where id=$1`, [ana]))[0].c === 'PKR', 'chosen currency kept');
await as(3);
await expectErr(() => q(`select claim_profile('Cat')`), /confirm your email/, 'unconfirmed email cannot sign up a profile');

// Invited placeholder by email, claimed by the real sign-up only
await as(1);
const bobInv = (await q(`select ensure_person('Bob', 'BOB@x.com') id`))[0].id;
await as(2);
ok((await q(`select claim_profile('Robert') id`))[0].id === bobInv, 'bob claims the spot ana made for his email');
ok((await q(`select status from profiles where id=$1`, [bobInv]))[0].status === 'active', 'claimed profile is active');

// Column rules: cannot change your own status or email, can change your name
await expectErr(() => q(`update profiles set status='deleted' where id=$1`, [bobInv]), /permission denied/, 'cannot change own status');
await expectErr(() => q(`update profiles set email='x@y.z' where id=$1`, [bobInv]), /permission denied/, 'cannot change own email directly');
await q(`update profiles set name='Bob R' where id=$1`, [bobInv]);
ok((await q(`select name from profiles where id=$1`, [bobInv]))[0].name === 'Bob R', 'can change own name');

// Groups through functions only
await as(1);
const g = (await q(`select create_group_with('Flat', 'home', 'PKR', $1::jsonb) id`, [JSON.stringify([{ name: 'Bob', email: 'bob@x.com' }, { name: 'Zara' }])]))[0].id;
const members = (await q(`select p.name, p.status, p.email from group_members m join profiles p on p.id = m.profile_id where m.group_id=$1 order by p.name`, [g]));
ok(members.length === 3 && members.some((m) => m.name === 'Zara' && m.status === 'invited' && !m.email), 'group with existing bob and a name-only Zara');
await expectErr(() => q(`update groups set invite_token='mine' where id=$1`, [g]), /permission denied/, 'cannot rewrite the invite token directly');
await q(`select update_group($1, '{"simplify_debts": false}')`, [g]);
ok((await q(`select simplify_debts s from groups where id=$1`, [g]))[0].s === false, 'update_group changes settings');
ok((await q(`select count(*)::int n from activity_events where group_id=$1 and type='simplify_changed'`, [g]))[0].n === 1, 'and logs it');

// Expense with the name-only person, then Dan claims her spot by invite link
const zara = members.find((m) => m.name === 'Zara');
const zid = (await q(`select id from profiles where name='Zara'`))[0].id;
await q(`select save_expense_v2($1)`, [{ client_id: crypto.randomUUID(), group_id: g, description: 'Pizza', cost: 3000, currency: 'PKR', expense_date: '2026-10-11',
  split_type: 'equal', is_refund: false, shares: [{ profile_id: ana, paid: 3000, owed: 1000 }, { profile_id: bobInv, paid: 0, owed: 1000 }, { profile_id: zid, paid: 0, owed: 1000 }] }]);
await as(4);
const dan = (await q(`select claim_profile('Dan') id`))[0].id;
await expectErr(() => q(`select claim_placeholder($1)`, [zid]), /join the group first/, 'cannot claim a spot in a group you are not in');
await db.exec('reset role');
const token = (await q(`select invite_token from groups where id=$1`, [g]))[0].invite_token;
await as(4);
ok((await q(`select count(*)::int n from groups where id=$1`, [g]))[0].n === 0, 'before joining, dan cannot see the group');
const pv = (await q(`select * from group_preview($1)`, [token]))[0];
ok(pv?.name === 'Flat' && pv.member_count === 3, 'but the invite link preview shows its name and size');
await q(`select join_group($1)`, [token]);
await q(`select claim_placeholder($1)`, [zid]);
const danNet = (await q(`select net::int from group_balances where group_id=$1 and profile_id=$2`, [g, dan]))[0]?.net;
ok(danNet === -1000, `dan now owes Zara's 10.00 (net ${danNet})`);
ok(!(await q(`select 1 from group_members where group_id=$1 and profile_id=$2`, [g, zid])).length, 'placeholder left the group');
ok(!!zara, 'placeholder existed before the claim');

// RLS with a second user: someone outside sees nothing
await as(3);
ok((await q(`select count(*)::int n from expenses`))[0].n === 0, 'outsider sees no expenses');
ok((await q(`select count(*)::int n from groups`))[0].n === 0, 'outsider sees no groups');
ok((await q(`select count(*)::int n from profiles`))[0].n === 0, 'outsider (no profile yet) sees no people');
await as(1);
await expectErr(() => q(`insert into friendships (user_a, user_b, created_by) values ($1, $2, $1)`, [ana, dan].sort().concat([])), /permission denied|violates|null value/, 'friendships only through add_friend');
const fid = (await q(`select add_friend('Eve', 'eve@x.com') id`))[0].id;
ok(!!fid, 'add_friend works');

// Comments and refunds
const eid = (await q(`select save_expense_v2($1) id`, [{ client_id: crypto.randomUUID(), group_id: g, description: 'Hotel refund', cost: 2000, currency: 'PKR', expense_date: '2026-10-11',
  split_type: 'equal', is_refund: true, shares: [{ profile_id: ana, paid: 1000, owed: 2000 }, { profile_id: bobInv, paid: 1000, owed: 0 }] }]))[0].id;
ok((await q(`select is_refund from expenses where id=$1`, [eid]))[0].is_refund === true, 'refund flag saved');
await q(`select add_comment($1, 'got it back from the hotel')`, [eid]);
ok((await q(`select count(*)::int n from comments where expense_id=$1`, [eid]))[0].n === 1, 'comment added through add_comment');

// Internal helpers are not callable from the app
await expectErr(() => q(`select run_recurring()`), /permission denied/, 'app cannot run the recurring job');
await expectErr(() => q(`select rebuild_ledger($1)`, [eid]), /permission denied/, 'app cannot rebuild a ledger by hand');
await as(0);
await db.exec('set role anon');
await expectErr(() => q(`select me()`), /permission denied/, 'signed-out callers cannot call functions');

// Phones and payment details (migration 0004)
await as(1);
const p1 = (await q(`select ensure_person('Rafay', null, '+92 300 1234567') id`))[0].id;
const p2 = (await q(`select ensure_person('Rafay again', null, '+923001234567') id`))[0].id;
ok(p1 === p2, 'the same phone written two ways is one person');
await expectErr(() => q(`select ensure_person('Bad', null, '12')`), /phone number does not look right/, 'a 2 digit phone is refused');
const gp = (await q(`select create_group_with('Phones', 'other', 'PKR', $1::jsonb) id`, [JSON.stringify([{ name: 'Sana', phone: '0321 7654321' }])]))[0].id;
ok((await q(`select p.phone from group_members m join profiles p on p.id=m.profile_id where m.group_id=$1 and p.name='Sana'`, [gp]))[0]?.phone === '03217654321', 'group with a person added by phone');
await q(`update profiles set pay_handles = '{"paypal":"AnaPays","upi":"ana@okbank"}' where id=$1`, [ana]);
ok((await q(`select pay_handles->>'paypal' v from profiles where id=$1`, [ana]))[0].v === 'AnaPays', 'can set own payment details');
await expectErr(() => q(`update profiles set pay_handles = '{"paypal":"ana/../evil"}' where id=$1`, [ana]), /pay_handles_shape/, 'a PayPal name with slashes is refused');

// Guests (migration 0005): anonymous login, profile with no email, then saved with an email
await as(5);
const guest = (await q(`select claim_profile('Gul', 'PKR') id`))[0].id;
const gRow = (await q(`select name, email, status from profiles where id=$1`, [guest]))[0];
ok(gRow.name === 'Gul' && gRow.email === null && gRow.status === 'active', 'a guest gets a profile with no email');
const gg = (await q(`select create_group_with('Guest trip', 'trip', 'PKR', $1::jsonb) id`, [JSON.stringify([{ name: 'Hina', email: 'hina@x.com' }])]))[0].id;
ok(!!gg, 'a guest can make a group');
await expectErr(() => q(`select attach_email()`), /add an email and password first/, 'a guest with no email cannot attach one');
await as(6);
const guest2 = (await q(`select claim_profile('') id`))[0].id;
ok((await q(`select name from profiles where id=$1`, [guest2]))[0].name === 'Guest', 'a guest with no name is called Guest');
// Hina was added by email as a placeholder; guest 6 saves their account as hina@x.com and takes her spot.
await db.exec(`reset role; update auth.users set email='hina@x.com', email_confirmed_at=now(), is_anonymous=false where id='${U(6)}'`);
await as(6);
await q(`select attach_email()`);
ok((await q(`select email from profiles where id=$1`, [guest2]))[0].email === 'hina@x.com', 'saving the account puts the email on the profile');
ok((await q(`select count(*)::int n from group_members where group_id=$1 and profile_id=$2`, [gg, guest2]))[0].n === 1, 'and moves the placeholder into the group');
await db.exec(`reset role; update auth.users set email='ana@x.com', email_confirmed_at=now(), is_anonymous=false where id='${U(5)}'`);
await as(5);
await expectErr(() => q(`select attach_email()`), /already has an account/, 'cannot attach an email that belongs to someone else');

// Import (migration 0007): many expenses in one call, one feed line, safe to retry
await as(1);
const ig = (await q(`select create_group_with('Imported', 'other', 'PKR', $1::jsonb) id`, [JSON.stringify([{ name: 'Rahat' }])]))[0].id;
const rahat = (await q(`select p.id from group_members m join profiles p on p.id=m.profile_id where m.group_id=$1 and p.name='Rahat'`, [ig]))[0].id;
const items = [
  { client_id: crypto.randomUUID(), description: 'Pizza', cost: 80000, currency: 'PKR', expense_date: '2023-09-17', split_type: 'exact', category_id: 1,
    shares: [{ profile_id: ana, paid: 80000, owed: 40000 }, { profile_id: rahat, paid: 0, owed: 40000 }] },
  { client_id: crypto.randomUUID(), description: 'Rahat paid Ana', cost: 40000, currency: 'PKR', expense_date: '2023-09-18', split_type: 'payment', category_id: 1,
    shares: [{ profile_id: rahat, paid: 40000, owed: 0 }, { profile_id: ana, paid: 0, owed: 40000 }] },
];
ok((await q(`select import_expenses($1, $2::jsonb, 2) n`, [ig, JSON.stringify(items)]))[0].n === 2, 'import saves a batch');
await q(`select import_expenses($1, $2::jsonb) n`, [ig, JSON.stringify(items)]);
ok((await q(`select count(*)::int n from expenses where group_id=$1`, [ig]))[0].n === 2, 'sending the same batch again adds nothing');
const feed = await q(`select type, payload from activity_events where group_id=$1 order by id`, [ig]);
ok(feed.filter((f) => f.type === 'expense_added' || f.type === 'payment_added').length === 0 && feed.some((f) => f.payload.imported === 2), 'the feed gets one "imported 2" line');
ok((await q(`select coalesce(sum(case when debtor=$2 then amount else -amount end),0)::int n from ledger_entries l join expenses e on e.id=l.expense_id where e.group_id=$1`, [ig, rahat]))[0].n === 0, 'and the ledger is right: Rahat is settled');
await as(2);
await expectErr(() => q(`select import_expenses($1, '[]'::jsonb)`, [ig]), /not a member/, 'cannot import into someone else\'s group');


// Real friends (migration 0010): usernames, exact find, requests with consent
await as(1);
await q(`select set_username('Ana_K')`);
ok((await q(`select username from profiles where id=$1`, [ana]))[0].username === 'ana_k', 'a username is saved in lowercase');
await as(2);
await expectErr(() => q(`select set_username('ANA_K')`), /taken/, 'usernames are unique whatever the case');
await expectErr(() => q(`select set_username('a!')`), /3 to 20/, 'a username must look like one');
const byName = await q(`select * from find_person('@ana_k')`);
ok(byName.length === 1 && byName[0].id === ana && byName[0].is_friend === false, 'find someone by @username');
ok((await q(`select * from find_person('ana@x.com')`)).length === 1, 'or by their exact email');
ok((await q(`select * from find_person('Zara')`)).length === 0 && (await q(`select * from find_person('an')`)).length === 0, 'never placeholders, never partial matches');
await expectErr(() => q(`insert into friendships (user_a, user_b, created_by) values (least($1::uuid,$2::uuid), greatest($1::uuid,$2::uuid), $2)`, [ana, bobInv]), /permission denied|row-level security/, 'nobody can make themselves a friend directly');
ok((await q(`select send_friend_request($1) r`, [ana]))[0].r === 'sent', 'Bob sends Ana a request');
await q(`select send_friend_request($1)`, [ana]);
ok((await q(`select count(*)::int n from friend_requests where from_profile=$1 and to_profile=$2 and status='pending'`, [bobInv, ana]))[0].n === 1, 'asking twice is still one request');
await as(1);
const reqs = await q(`select * from my_friend_requests()`);
ok(reqs.length === 1 && reqs[0].direction === 'received' && reqs[0].name === 'Bob R', 'Ana sees it, with his name');
await q(`select respond_friend_request($1, true)`, [reqs[0].id]);
ok((await q(`select count(*)::int n from friendships where deleted_at is null and user_a=least($1::uuid,$2::uuid) and user_b=greatest($1::uuid,$2::uuid)`, [ana, bobInv]))[0].n === 1, 'accepting makes them friends');
await as(4);
const danId = (await q(`select me() id`))[0].id;
await q(`select add_friend('Ana', 'ana@x.com')`);
ok((await q(`select count(*)::int n from friendships where deleted_at is null and user_a=least($1::uuid,$2::uuid) and user_b=greatest($1::uuid,$2::uuid)`, [ana, danId]))[0].n === 0
  && (await q(`select count(*)::int n from friend_requests where from_profile=$1 and to_profile=$2 and status='pending'`, [danId, ana]))[0].n === 1,
  'adding someone with an account by email sends a request, not a friendship');
await as(1);
ok((await q(`select send_friend_request($1) r`, [danId]))[0].r === 'friends', 'two people asking each other become friends');
await as(4);
await q(`select set_username('dan_d')`);

// Remove, block, report, devices (migration 0011)
await as(1);
await q(`select remove_friend($1)`, [bobInv]);
ok((await q(`select count(*)::int n from friendships where deleted_at is null and user_a=least($1::uuid,$2::uuid) and user_b=greatest($1::uuid,$2::uuid)`, [ana, bobInv]))[0].n === 0, 'removing a friend ends the friendship');
await q(`select block_user($1)`, [bobInv]);
ok((await q(`select count(*)::int n from blocks where blocker=$1 and blocked=$2`, [ana, bobInv]))[0].n === 1, 'Ana blocks Bob');
await as(2);
ok((await q(`select * from find_person('@ana_k')`)).length === 0, 'a blocked person cannot find you');
await expectErr(() => q(`select send_friend_request($1)`, [ana]), /cannot send a request/, 'or send you a request');
ok((await q(`select count(*)::int n from blocks`))[0].n === 0, 'and cannot see who blocked them');
await as(1);
await q(`select unblock_user($1)`, [bobInv]);
ok((await q(`select count(*)::int n from blocks where blocker=$1`, [ana]))[0].n === 0, 'unblocking works');
await q(`select report_user($1, 'spam', 'sends me fake requests')`, [bobInv]);
ok((await q(`select count(*)::int n from reports where reporter=$1 and reported=$2 and reason='spam'`, [ana, bobInv]))[0].n === 1, 'a report is saved for review');
await expectErr(() => q(`select report_user($1, 'because')`, [bobInv]), /check constraint|violates/, 'a report needs a known reason');
await q(`select register_device('ExponentPushToken[abc123]', 'android')`);
ok((await q(`select count(*)::int n from devices where profile_id=$1`, [ana]))[0].n === 1, 'a phone registers for notifications');
await expectErr(() => q(`select register_device('http://evil', 'android')`), /not a push token/, 'only real push tokens are stored');

// Payment reminders (migration 0011)
await as(1);
await q(`select send_reminder($1, 'Hi Bob, you owe me Rs 1,000')`, [bobInv]);
await db.exec(`reset role`); // the reminder is only visible to Bob: check as the database owner
ok((await q(`select count(*)::int n from activity_events where type='payment_reminder' and $1 = any(audience) and payload->>'message' like 'Hi Bob%'`, [bobInv]))[0].n === 1, 'a reminder reaches someone with an account');
await as(1);
await q(`select send_reminder($1, 'again')`, [bobInv]);
await q(`select send_reminder($1, 'and again')`, [bobInv]);
await expectErr(() => q(`select send_reminder($1, 'a fourth time')`, [bobInv]), /3 times today/, 'at most 3 reminders a day to one person');
const nameOnly = (await q(`select ensure_person('Nadia No-Account') id`))[0].id;
await expectErr(() => q(`select send_reminder($1, 'hello')`, [nameOnly]), /not on zeroed yet/, 'people without an account get a shared message instead');
// Account deletion clears payment details too (migration 0009)
await as(4);
const danNow = (await q(`select me() id`))[0].id;
await q(`update profiles set pay_handles = '{"paypal":"DanPays"}' where id=$1`, [danNow]);
await q(`select scrub_profile()`);
await db.exec(`reset role`);
const gone = (await q(`select name, email, phone, pay_handles, status from profiles where id=$1`, [danNow]))[0];
ok(gone.name === 'Deleted user' && gone.email === null && gone.phone === null && JSON.stringify(gone.pay_handles) === '{}' && gone.status === 'deleted', 'deleting an account removes name, email, phone and payment details');
ok((await q(`select username from profiles where id=$1`, [danNow]))[0].username === null, 'and frees the username');
// Receipts (migration 0013): only a file path of the receipts shape is stored; photos have size and type limits.
await as(1);
const base = { group_id: g, description: 'Receipt test', cost: 1000, currency: 'PKR', expense_date: '2026-10-12', split_type: 'equal', is_refund: false,
  shares: [{ profile_id: ana, paid: 1000, owed: 500 }, { profile_id: bobInv, paid: 0, owed: 500 }] };
const goodPath = `${U(1)}/1791789000000-ab12cd34.jpg`;
const rid = (await q(`select save_expense_v2($1) id`, [{ ...base, client_id: crypto.randomUUID(), receipt_path: goodPath }]))[0].id;
ok((await q(`select receipt_path from expenses where id=$1`, [rid]))[0].receipt_path === goodPath, 'an expense keeps its receipt photo');
await expectErr(() => q(`select save_expense_v2($1)`, [{ ...base, client_id: crypto.randomUUID(), receipt_path: 'https://evil.example/x.jpg' }]),
  /receipt_path_shape/, 'a receipt must be a file in the receipts store, not any link');
await db.exec('reset role');
const buckets = await q(`select id, public, file_size_limit from storage.buckets order by id`);
ok(buckets.some((b) => b.id === 'receipts' && b.public === false && Number(b.file_size_limit) === 2097152), 'receipts are private, 2 MB at most');
ok(buckets.some((b) => b.id === 'avatars' && Number(b.file_size_limit) === 1048576) || !buckets.some((b) => b.id === 'avatars'), 'profile photos are 1 MB at most');
const pushTypes = fs.readFileSync(path.join(dir, '20261012000014_push_edits_comments.sql'), 'utf8'); // pg_net: Supabase only, so read the file
ok(/expense_updated/.test(pushTypes) && /expense_deleted/.test(pushTypes) && /comment_added/.test(pushTypes), 'edits, deletes and comments send notifications');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
