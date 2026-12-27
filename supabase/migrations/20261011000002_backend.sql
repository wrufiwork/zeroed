-- zeroed: what the online version needs on top of the first migration.
-- Fixes two holes in 0001 (claiming by an email the client sends; profile
-- and group rows writable in full) and adds the RPCs the app calls.

-- ---------------------------------------------------------------- columns

alter table expenses add column if not exists is_refund boolean not null default false;

-- Name-only people are allowed while invited (fixes.md #6). They are claimed by invite link.
alter table profiles drop constraint if exists reachable;
alter table profiles add constraint reachable check (
  status <> 'active' or email is not null or phone is not null or auth_user_id is not null);

-- ---------------------------------------------------------------- write rules

-- Profiles: people may change only these columns of their own row.
revoke update on profiles from anon, authenticated;
grant update (name, avatar_path, default_currency, locale, notify_email, notify_push, activity_read_at) on profiles to authenticated;

-- Groups and friendships change only through the functions below, which also log activity.
drop policy if exists edit_groups on groups;
drop policy if exists add_friendships on friendships;
drop policy if exists end_friendships on friendships;
revoke insert, update, delete on groups, group_members, friendships, expenses, expense_shares, expense_items,
  ledger_entries, expense_revisions, activity_events, currencies, categories, exchange_rates from anon, authenticated;

-- Comments: insert your own; "delete" sets deleted_at on your own.
revoke update on comments from anon, authenticated;
grant update (deleted_at) on comments to authenticated;
revoke delete on comments from anon, authenticated;

-- ---------------------------------------------------------------- sign up

-- Replaces claim_profile(text, text): the email now comes from auth.users and
-- must be confirmed, never from the client.
drop function if exists claim_profile(text, text);
create or replace function claim_profile(display_name text, currency text default 'USD') returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; mail text;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select id into pid from profiles where auth_user_id = auth.uid();
  if pid is not null then return pid; end if;
  select u.email into mail from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
  if mail is null then raise exception 'confirm your email first' using errcode = '42501'; end if;
  update profiles set auth_user_id = auth.uid(), status = 'active'
    where email = mail and auth_user_id is null and status = 'invited'
    returning id into pid;
  if pid is null then
    insert into profiles (auth_user_id, name, email, status, default_currency)
    values (auth.uid(), coalesce(nullif(trim(display_name), ''), split_part(mail, '@', 1)), mail, 'active',
            case when exists (select 1 from currencies where code = currency) then currency else 'USD' end)
    returning id into pid;
  end if;
  return pid;
end $$;

-- ---------------------------------------------------------------- people

-- Find someone by email, or make an invited placeholder (name only is fine).
create or replace function ensure_person(p_name text, p_email text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := me(); pid uuid; mail citext := nullif(lower(trim(p_email)), '');
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if mail is not null and mail !~ '^\S+@\S+\.\S+$' then raise exception 'that email does not look right' using errcode = '22023'; end if;
  if mail is not null then select id into pid from profiles where email = mail; end if;
  if pid is not null then return pid; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'enter a name' using errcode = '22023'; end if;
  insert into profiles (name, email, status, invited_by, default_currency)
  values (trim(p_name), mail, 'invited', uid, (select default_currency from profiles where id = uid))
  returning id into pid;
  return pid;
end $$;

create or replace function add_friend(p_name text, p_email text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := me(); pid uuid := ensure_person(p_name, p_email); a uuid; b uuid;
begin
  if pid = uid then raise exception 'that is you' using errcode = '22023'; end if;
  a := least(uid, pid); b := greatest(uid, pid);
  insert into friendships (user_a, user_b, created_by) values (a, b, uid)
    on conflict (user_a, user_b) do update set deleted_at = null;
  insert into activity_events (actor_id, type, audience, payload)
  values (uid, 'friend_added', array[uid, pid], jsonb_build_object('name', (select name from profiles where id = pid)));
  return pid;
end $$;

-- A name-only placeholder in a group you are in becomes you: everything they
-- were part of moves to your profile. Used from the invite link screen.
create or replace function claim_placeholder(p_placeholder uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := me(); ph profiles%rowtype;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into ph from profiles where id = p_placeholder for update;
  if not found or ph.status <> 'invited' or ph.auth_user_id is not null or ph.email is not null then
    raise exception 'that spot cannot be claimed' using errcode = '42501';
  end if;
  if not exists (select 1 from group_members a join group_members b on a.group_id = b.group_id
                 where a.profile_id = uid and a.left_at is null and b.profile_id = p_placeholder) then
    raise exception 'join the group first' using errcode = '42501';
  end if;
  if exists (select 1 from expense_shares a join expense_shares b on a.expense_id = b.expense_id
             where a.profile_id = uid and b.profile_id = p_placeholder) then
    raise exception 'you and that spot share an expense already; ask the group to merge them' using errcode = '22023';
  end if;
  update expense_shares set profile_id = uid where profile_id = p_placeholder;
  update ledger_entries set debtor = uid where debtor = p_placeholder;
  update ledger_entries set creditor = uid where creditor = p_placeholder;
  update expenses set created_by = uid where created_by = p_placeholder;
  delete from group_members g where g.profile_id = p_placeholder
    and exists (select 1 from group_members m where m.group_id = g.group_id and m.profile_id = uid);
  update group_members set profile_id = uid where profile_id = p_placeholder;
  update activity_events set audience = array_replace(audience, p_placeholder, uid) where p_placeholder = any (audience);
  update profiles set status = 'deleted', name = ph.name || ' (claimed)' where id = p_placeholder;
end $$;

-- ---------------------------------------------------------------- groups

-- Replaces create_group(text, text, text, uuid[]) with a version that takes
-- people by name and email, so new people need no second round trip.
create or replace function create_group_with(p_name text, p_type text, p_currency text, p_people jsonb default '[]')
returns uuid language plpgsql security definer set search_path = public as $$
declare ids uuid[] := '{}'; x jsonb;
begin
  for x in select * from jsonb_array_elements(p_people) loop
    if coalesce(trim(x->>'name'), '') <> '' or coalesce(trim(x->>'email'), '') <> '' then
      ids := ids || ensure_person(x->>'name', x->>'email');
    end if;
  end loop;
  return create_group(p_name, p_type, p_currency, ids);
end $$;

create or replace function add_person_to_group(g uuid, p_name text, p_email text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if not is_member(g) then raise exception 'not a member of this group' using errcode = '42501'; end if;
  pid := ensure_person(p_name, p_email);
  if exists (select 1 from group_members where group_id = g and profile_id = pid and left_at is null) then
    raise exception '% is already in this group', (select name from profiles where id = pid) using errcode = '22023';
  end if;
  perform add_member(g, pid);
  return pid;
end $$;

create or replace function update_group(g uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_member(g) then raise exception 'not a member of this group' using errcode = '42501'; end if;
  if p ? 'name' and coalesce(trim(p->>'name'), '') = '' then raise exception 'give the group a name' using errcode = '22023'; end if;
  update groups set
    name = coalesce(trim(p->>'name'), name),
    type = coalesce(p->>'type', type),
    default_currency = coalesce(p->>'default_currency', default_currency),
    simplify_debts = coalesce((p->>'simplify_debts')::boolean, simplify_debts)
  where id = g;
  insert into activity_events (actor_id, type, group_id, audience, payload)
  select me(), case when p ? 'simplify_debts' then 'simplify_changed' else 'group_updated' end, g, array_agg(profile_id),
         case when p ? 'simplify_debts' then jsonb_build_object('on', (p->>'simplify_debts')::boolean) else jsonb_build_object('name', (select name from groups where id = g)) end
  from group_members where group_id = g and left_at is null;
end $$;

create or replace function delete_group(g uuid, restore boolean default false) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from group_members where group_id = g and profile_id = me() and left_at is null) then
    raise exception 'not a member of this group' using errcode = '42501';
  end if;
  update groups set deleted_at = case when restore then null else now() end where id = g;
  insert into activity_events (actor_id, type, group_id, audience, payload)
  select me(), case when restore then 'group_restored' else 'group_deleted' end, g, array_agg(profile_id),
         jsonb_build_object('name', (select name from groups where id = g))
  from group_members where group_id = g and left_at is null;
end $$;

-- A deleted group is still visible to its members (to restore it).
drop policy if exists see_groups on groups;
create policy see_groups on groups for select using (
  exists (select 1 from group_members m where m.group_id = groups.id and m.profile_id = me() and m.left_at is null));


-- What the invite link screen shows before you join: you cannot see the group yet (RLS).
create or replace function group_preview(token text) returns table (id uuid, name text, type text, member_count int)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, g.type, (select count(*)::int from group_members m where m.group_id = g.id and m.left_at is null)
  from groups g where g.invite_token = token and g.deleted_at is null
$$;

-- ---------------------------------------------------------------- expenses

-- save_expense gains is_refund. Wrap the original so its checks stay in one place.
create or replace function save_expense_v2(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare eid uuid;
begin
  eid := save_expense(p);
  update expenses set is_refund = coalesce((p->>'is_refund')::boolean, false) where id = eid;
  return eid;
end $$;

create or replace function add_comment(e uuid, body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid; x expenses%rowtype; audience uuid[];
begin
  if not can_see_expense(e) then raise exception 'expense not found' using errcode = 'P0002'; end if;
  if length(trim(body)) = 0 then raise exception 'write something first' using errcode = '22023'; end if;
  select * into x from expenses where id = e;
  insert into comments (expense_id, author_id, body) values (e, me(), trim(body)) returning id into cid;
  select coalesce(array_agg(distinct p), '{}') into audience from (
    select profile_id p from group_members where group_id = x.group_id and left_at is null
    union select profile_id from expense_shares where expense_id = e) a;
  insert into activity_events (actor_id, type, group_id, expense_id, audience, payload)
  values (me(), 'comment_added', x.group_id, e, audience, jsonb_build_object('description', x.description, 'body', left(trim(body), 80)));
  return cid;
end $$;

-- Lock functions to signed-in callers. Internal helpers are not callable from the app.
-- Functions are executable by PUBLIC by default, so revoke from PUBLIC, then grant back to signed-in users.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function rebuild_ledger(uuid), run_recurring(date), allocate(bigint, numeric[]), touch_updated_at() from authenticated;
