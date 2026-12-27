-- zeroed: add people by phone number, and payment details for settle up.

-- How friends can pay you: PayPal.me name, Venmo username, UPI ID, free text.
-- zeroed only shows these and opens the person's own app; it never moves money.
alter table profiles add column if not exists pay_handles jsonb not null default '{}';
alter table profiles add constraint pay_handles_shape check (
  jsonb_typeof(pay_handles) = 'object'
  and coalesce(pay_handles->>'paypal', '') ~ '^[A-Za-z0-9]{0,20}$'
  and coalesce(pay_handles->>'venmo', '') ~ '^([A-Za-z0-9_-]{5,30})?$'
  and coalesce(pay_handles->>'upi', '') ~ '^([A-Za-z0-9._-]{2,255}@[A-Za-z]{2,64})?$'
  and length(coalesce(pay_handles->>'other', '')) <= 120);
grant update (pay_handles) on profiles to authenticated;

-- Same rule as the app: +digits or digits, 7 to 15 of them.
create or replace function normalize_phone(p text) returns text language sql immutable as $$
  select case when p is null or trim(p) = '' then null
              when trim(p) !~ '^\+?[0-9 ().-]+$' then 'invalid'
              when length(regexp_replace(p, '\D', '', 'g')) not between 7 and 15 then 'invalid'
              else (case when trim(p) like '+%' then '+' else '' end) || regexp_replace(p, '\D', '', 'g') end
$$;

-- ensure_person now finds or makes people by email or phone.
drop function if exists ensure_person(text, text);
create or replace function ensure_person(p_name text, p_email text default null, p_phone text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := me(); pid uuid; mail citext := nullif(lower(trim(p_email)), ''); ph text := normalize_phone(p_phone);
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if mail is not null and mail !~ '^\S+@\S+\.\S+$' then raise exception 'that email does not look right' using errcode = '22023'; end if;
  if ph = 'invalid' then raise exception 'that phone number does not look right' using errcode = '22023'; end if;
  select id into pid from profiles where (mail is not null and email = mail) or (ph is not null and phone = ph) limit 1;
  if pid is not null then return pid; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'enter a name' using errcode = '22023'; end if;
  insert into profiles (name, email, phone, status, invited_by, default_currency)
  values (trim(p_name), mail, ph, 'invited', uid, (select default_currency from profiles where id = uid))
  returning id into pid;
  return pid;
end $$;

drop function if exists add_friend(text, text);
create or replace function add_friend(p_name text, p_email text default null, p_phone text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := me(); pid uuid := ensure_person(p_name, p_email, p_phone); a uuid; b uuid;
begin
  if pid = uid then raise exception 'that is you' using errcode = '22023'; end if;
  a := least(uid, pid); b := greatest(uid, pid);
  insert into friendships (user_a, user_b, created_by) values (a, b, uid)
    on conflict (user_a, user_b) do update set deleted_at = null;
  insert into activity_events (actor_id, type, audience, payload)
  values (uid, 'friend_added', array[uid, pid], jsonb_build_object('name', (select name from profiles where id = pid)));
  return pid;
end $$;

drop function if exists add_person_to_group(uuid, text, text);
create or replace function add_person_to_group(g uuid, p_name text, p_email text default null, p_phone text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if not is_member(g) then raise exception 'not a member of this group' using errcode = '42501'; end if;
  pid := ensure_person(p_name, p_email, p_phone);
  if exists (select 1 from group_members where group_id = g and profile_id = pid and left_at is null) then
    raise exception '% is already in this group', (select name from profiles where id = pid) using errcode = '22023';
  end if;
  perform add_member(g, pid);
  return pid;
end $$;

create or replace function create_group_with(p_name text, p_type text, p_currency text, p_people jsonb default '[]')
returns uuid language plpgsql security definer set search_path = public as $$
declare ids uuid[] := '{}'; x jsonb;
begin
  for x in select * from jsonb_array_elements(p_people) loop
    if coalesce(trim(x->>'name'), '') <> '' or coalesce(trim(x->>'email'), '') <> '' or coalesce(trim(x->>'phone'), '') <> '' then
      ids := ids || ensure_person(x->>'name', x->>'email', x->>'phone');
    end if;
  end loop;
  return create_group(p_name, p_type, p_currency, ids);
end $$;

-- A spot made with a phone number (no email) can be claimed from the invite link, like a name-only one.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function rebuild_ledger(uuid), run_recurring(date), allocate(bigint, numeric[]), touch_updated_at() from authenticated;
