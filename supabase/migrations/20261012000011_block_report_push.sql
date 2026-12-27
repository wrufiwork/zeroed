-- Friend profile actions (remove, block, report) and push notifications.

-- ---------------------------------------------------------------- remove a friend
create or replace function remove_friend(p_other uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := me();
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  update friendships set deleted_at = now()
    where user_a = least(uid, p_other) and user_b = greatest(uid, p_other) and deleted_at is null;
end $$;

-- ---------------------------------------------------------------- blocking
-- A block ends the friendship, cancels requests both ways, stops them finding
-- you or sending requests, and stops notifications from them. Shared groups
-- stay (the money in them is real); the app hides them from your list.
create table if not exists blocks (
  blocker uuid not null references profiles(id) on delete cascade,
  blocked uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
alter table blocks enable row level security;
drop policy if exists see_own_blocks on blocks;
create policy see_own_blocks on blocks for select using (blocker = me());

create or replace function block_user(p_other uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := me();
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_other = uid then raise exception 'that is you' using errcode = '22023'; end if;
  insert into blocks (blocker, blocked) values (uid, p_other) on conflict do nothing;
  update friendships set deleted_at = now()
    where user_a = least(uid, p_other) and user_b = greatest(uid, p_other) and deleted_at is null;
  update friend_requests set status = 'cancelled', responded_at = now()
    where status = 'pending' and ((from_profile = uid and to_profile = p_other) or (from_profile = p_other and to_profile = uid));
end $$;

create or replace function unblock_user(p_other uuid) returns void
language sql security definer set search_path = public as $$
  delete from blocks where blocker = me() and blocked = p_other
$$;

-- Blocked people cannot find you or send you requests (either direction).
create or replace function find_person(p_handle text)
returns table (id uuid, name text, username text, avatar_path text, is_friend boolean, request text)
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := me(); h text := lower(trim(coalesce(p_handle, '')));
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if length(h) < 3 then return; end if;
  return query
  select p.id, p.name, p.username::text, p.avatar_path,
    exists (select 1 from friendships f where f.deleted_at is null and f.user_a = least(uid, p.id) and f.user_b = greatest(uid, p.id)),
    (select case when r.from_profile = uid then 'sent' else 'received' end from friend_requests r
      where r.status = 'pending' and ((r.from_profile = uid and r.to_profile = p.id) or (r.from_profile = p.id and r.to_profile = uid)) limit 1)
  from profiles p
  where p.auth_user_id is not null and p.status = 'active' and p.id <> uid
    and not exists (select 1 from blocks b where (b.blocker = p.id and b.blocked = uid) or (b.blocker = uid and b.blocked = p.id))
    and (case when h like '%@%' and h !~ '^@' then p.email = h else p.username = ltrim(h, '@') end)
  limit 1;
end $$;

create or replace function send_friend_request(p_to uuid) returns text
language plpgsql security definer set search_path = public as $$
declare uid uuid := me(); target profiles%rowtype; back uuid;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into target from profiles where id = p_to;
  if not found or target.auth_user_id is null or target.status <> 'active' then raise exception 'that person does not have an account' using errcode = '22023'; end if;
  if p_to = uid then raise exception 'that is you' using errcode = '22023'; end if;
  if exists (select 1 from blocks b where (b.blocker = p_to and b.blocked = uid) or (b.blocker = uid and b.blocked = p_to)) then
    raise exception 'you cannot send a request to this person' using errcode = '42501';
  end if;
  if exists (select 1 from friendships f where f.deleted_at is null and f.user_a = least(uid, p_to) and f.user_b = greatest(uid, p_to)) then
    return 'friends';
  end if;
  select id into back from friend_requests where status = 'pending' and from_profile = p_to and to_profile = uid;
  if back is not null then
    update friend_requests set status = 'accepted', responded_at = now() where id = back;
    perform befriend(uid, p_to, uid);
    insert into activity_events (actor_id, type, audience, payload)
    values (uid, 'friend_added', array[uid, p_to], jsonb_build_object('name', target.name));
    return 'friends';
  end if;
  insert into friend_requests (from_profile, to_profile) values (uid, p_to) on conflict do nothing;
  insert into activity_events (actor_id, type, audience, payload)
  values (uid, 'friend_requested', array[p_to], jsonb_build_object('name', (select name from profiles where id = uid)));
  return 'sent';
end $$;

-- ---------------------------------------------------------------- reporting
-- Reports are kept for the owner to review in the Supabase dashboard.
create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid references profiles(id) on delete set null,
  reported uuid not null references profiles(id) on delete cascade,
  reason text not null check (reason in ('spam', 'harassment', 'fake', 'inappropriate', 'other')),
  details text check (length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'reviewed', 'closed')),
  created_at timestamptz not null default now()
);
alter table reports enable row level security;
drop policy if exists see_own_reports on reports;
create policy see_own_reports on reports for select using (reporter = me());

create or replace function report_user(p_other uuid, p_reason text, p_details text default null) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := me();
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_other = uid then raise exception 'that is you' using errcode = '22023'; end if;
  if (select count(*) from reports where reporter = uid and created_at > now() - interval '1 day') >= 10 then
    raise exception 'too many reports today' using errcode = '54000';
  end if;
  insert into reports (reporter, reported, reason, details) values (uid, p_other, p_reason, nullif(left(trim(coalesce(p_details, '')), 1000), ''));
end $$;

-- ---------------------------------------------------------------- devices for push
create or replace function register_device(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := me();
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_token !~ '^ExponentPushToken\[[A-Za-z0-9_-]+\]$' then raise exception 'not a push token' using errcode = '22023'; end if;
  insert into devices (profile_id, platform, push_token) values (uid, p_platform, p_token)
    on conflict (push_token) do update set profile_id = uid, platform = p_platform, last_seen_at = now();
end $$;

create or replace function forget_device(p_token text) returns void
language sql security definer set search_path = public as $$
  delete from devices where push_token = p_token and profile_id = me()
$$;

-- The people I blocked, with names (their profile may no longer be visible to me).
create or replace function my_blocks() returns table (id uuid, name text, username text, avatar_path text, blocked_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.username::text, p.avatar_path, b.created_at from blocks b join profiles p on p.id = b.blocked
  where b.blocker = me() order by b.created_at desc
$$;

revoke execute on function my_blocks() from public, anon;
grant execute on function my_blocks() to authenticated;
revoke execute on function remove_friend(uuid), block_user(uuid), unblock_user(uuid), report_user(uuid, text, text), register_device(text, text), forget_device(text) from public, anon;
grant execute on function remove_friend(uuid), block_user(uuid), unblock_user(uuid), report_user(uuid, text, text), register_device(text, text), forget_device(text) to authenticated;

alter table activity_events add column if not exists pushed_at timestamptz;

-- ---------------------------------------------------------------- payment reminders
alter table activity_events drop constraint if exists activity_events_type_check;
alter table activity_events add constraint activity_events_type_check check (type in (
  'expense_added','expense_updated','expense_deleted','expense_restored',
  'payment_added','comment_added','member_added','member_removed',
  'group_created','group_updated','group_deleted','group_restored',
  'friend_added','friend_removed','simplify_changed','friend_requested','payment_reminder'));

-- A friendly nudge to someone who owes you: a feed line and a notification for them.
-- At most 3 a day to the same person; nothing reaches someone who blocked you.
create or replace function send_reminder(p_to uuid, p_message text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := me(); msg text := left(trim(coalesce(p_message, '')), 280);
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_to = uid then raise exception 'that is you' using errcode = '22023'; end if;
  if msg = '' then raise exception 'write a message' using errcode = '22023'; end if;
  if not exists (select 1 from profiles where id = p_to and auth_user_id is not null and status = 'active') then
    raise exception 'they are not on zeroed yet: share the reminder instead' using errcode = '22023';
  end if;
  if exists (select 1 from blocks where blocker = p_to and blocked = uid) then return; end if;
  if (select count(*) from activity_events where actor_id = uid and type = 'payment_reminder' and p_to = any (audience)
      and created_at > now() - interval '1 day') >= 3 then
    raise exception 'you already reminded them 3 times today' using errcode = '54000';
  end if;
  insert into activity_events (actor_id, type, audience, payload)
  values (uid, 'payment_reminder', array[p_to], jsonb_build_object('message', msg, 'name', (select name from profiles where id = uid)));
end $$;
revoke execute on function send_reminder(uuid, text) from public, anon;
grant execute on function send_reminder(uuid, text) to authenticated;
