-- Real friends: usernames, finding people by exact email or username, and
-- friend requests that the other person accepts. Profile photos in storage.
--
-- Also closes two holes: the app could insert a friendship row directly, and
-- add_friend with an existing account's email made you friends at once. Both
-- let someone see a stranger's email, phone and payment details without their
-- consent. Friendships with real accounts now only come from an accepted request.

-- ---------------------------------------------------------------- usernames
alter table profiles add column if not exists username citext unique;
alter table profiles drop constraint if exists username_shape;
alter table profiles add constraint username_shape check (username is null or username ~ '^[a-z0-9_.]{3,20}$');

create or replace function set_username(p_username text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := me(); u text := lower(trim(both '@ ' from coalesce(p_username, '')));
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if u = '' then update profiles set username = null where id = uid; return; end if;
  if u !~ '^[a-z0-9_.]{3,20}$' then
    raise exception 'use 3 to 20 letters, numbers, dots or underscores' using errcode = '22023';
  end if;
  if exists (select 1 from profiles where username = u and id <> uid) then
    raise exception 'that username is taken' using errcode = '23505';
  end if;
  update profiles set username = u where id = uid;
end $$;

-- ---------------------------------------------------------------- finding people
-- Exact email or exact @username of someone with a real account. Never a list.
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
    and (case when h like '%@%' and h !~ '^@' then p.email = h else p.username = ltrim(h, '@') end)
  limit 1;
end $$;

-- ---------------------------------------------------------------- friend requests
create table if not exists friend_requests (
  id uuid primary key default gen_random_uuid(),
  from_profile uuid not null references profiles(id) on delete cascade,
  to_profile uuid not null references profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (from_profile <> to_profile)
);
create unique index if not exists friend_requests_one_pending on friend_requests (least(from_profile, to_profile), greatest(from_profile, to_profile)) where status = 'pending';
alter table friend_requests enable row level security;
drop policy if exists see_own_requests on friend_requests;
create policy see_own_requests on friend_requests for select using (from_profile = me() or to_profile = me());
-- Writes only through the functions below.

alter table activity_events drop constraint if exists activity_events_type_check;
alter table activity_events add constraint activity_events_type_check check (type in (
  'expense_added','expense_updated','expense_deleted','expense_restored',
  'payment_added','comment_added','member_added','member_removed',
  'group_created','group_updated','group_deleted','group_restored',
  'friend_added','friend_removed','simplify_changed','friend_requested'));

create or replace function befriend(x uuid, y uuid, actor uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into friendships (user_a, user_b, created_by) values (least(x, y), greatest(x, y), actor)
    on conflict (user_a, user_b) do update set deleted_at = null;
end $$;
revoke execute on function befriend(uuid, uuid, uuid) from public, anon, authenticated;

-- Returns 'sent', or 'friends' when they had already asked you.
create or replace function send_friend_request(p_to uuid) returns text
language plpgsql security definer set search_path = public as $$
declare uid uuid := me(); target profiles%rowtype; back uuid;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into target from profiles where id = p_to;
  if not found or target.auth_user_id is null or target.status <> 'active' then raise exception 'that person does not have an account' using errcode = '22023'; end if;
  if p_to = uid then raise exception 'that is you' using errcode = '22023'; end if;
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

create or replace function respond_friend_request(p_request uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := me(); r friend_requests%rowtype;
begin
  select * into r from friend_requests where id = p_request for update;
  if not found or r.status <> 'pending' then raise exception 'that request is no longer open' using errcode = '22023'; end if;
  if r.to_profile = uid then
    update friend_requests set status = case when p_accept then 'accepted' else 'declined' end, responded_at = now() where id = r.id;
    if p_accept then
      perform befriend(r.from_profile, uid, uid);
      insert into activity_events (actor_id, type, audience, payload)
      values (uid, 'friend_added', array[uid, r.from_profile], jsonb_build_object('name', (select name from profiles where id = uid)));
    end if;
  elsif r.from_profile = uid and not p_accept then
    update friend_requests set status = 'cancelled', responded_at = now() where id = r.id;
  else
    raise exception 'that request is not yours to answer' using errcode = '42501';
  end if;
end $$;

-- Open requests to and from me, with the other person's name (they are not visible as a profile yet).
create or replace function my_friend_requests()
returns table (id uuid, direction text, person uuid, name text, username text, avatar_path text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, case when r.to_profile = me() then 'received' else 'sent' end,
    p.id, p.name, p.username::text, p.avatar_path, r.created_at
  from friend_requests r join profiles p on p.id = case when r.to_profile = me() then r.from_profile else r.to_profile end
  where r.status = 'pending' and (r.to_profile = me() or r.from_profile = me())
  order by r.created_at desc
$$;

-- add_friend: a person without an account is added at once (a name to split with);
-- someone with an account gets a friend request instead.
create or replace function add_friend(p_name text, p_email text default null, p_phone text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := me(); pid uuid := ensure_person(p_name, p_email, p_phone); real boolean;
begin
  if pid = uid then raise exception 'that is you' using errcode = '22023'; end if;
  select auth_user_id is not null into real from profiles where id = pid;
  if real then
    perform send_friend_request(pid);
    return pid;
  end if;
  perform befriend(uid, pid, uid);
  insert into activity_events (actor_id, type, audience, payload)
  values (uid, 'friend_added', array[uid, pid], jsonb_build_object('name', (select name from profiles where id = pid)));
  return pid;
end $$;

-- Friendship rows only through the functions above; the app may still end one.
drop policy if exists add_friendships on friendships;
revoke insert on friendships from anon, authenticated;
revoke update on friendships from anon, authenticated;
grant update (deleted_at) on friendships to authenticated;

revoke execute on function set_username(text), find_person(text), send_friend_request(uuid), respond_friend_request(uuid, boolean), my_friend_requests() from public, anon;
grant execute on function set_username(text), find_person(text), send_friend_request(uuid), respond_friend_request(uuid, boolean), my_friend_requests() to authenticated;

-- ---------------------------------------------------------------- profile photos
-- Public bucket: a photo's address is long and random, and only its owner can
-- add, replace or remove files in their own folder (named by their login id).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists avatars_insert_own on storage.objects;
drop policy if exists avatars_update_own on storage.objects;
drop policy if exists avatars_delete_own on storage.objects;
create policy avatars_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_update_own on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- Deleting an account also frees the username and closes open requests.
create or replace function scrub_profile() returns void
language plpgsql security definer set search_path = public as $$
begin
  update friend_requests set status = 'cancelled', responded_at = now()
    where status = 'pending' and (from_profile = me() or to_profile = me());
  update profiles set name = 'Deleted user', email = null, phone = null, avatar_path = null, username = null,
    pay_handles = '{}', auth_user_id = null, status = 'deleted' where id = me();
end $$;

-- Owners can list their own photo folder (needed to remove every photo when an account is deleted).
drop policy if exists avatars_select_own on storage.objects;
create policy avatars_select_own on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
