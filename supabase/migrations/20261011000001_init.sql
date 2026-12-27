-- zeroed: first migration. Postgres 15+ on Supabase.
-- Money is always integer minor units (cents, paisa) plus a currency code.
-- Times are timestamptz in UTC. Expense "date" is a calendar date, no time zone.
-- Reads go through row level security. Every multi-row write goes through a
-- security definer function that checks membership and the money rules, so a
-- client can never write half an expense.

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;
create extension if not exists citext;

-- ---------------------------------------------------------------- reference

create table currencies (
  code text primary key check (code ~ '^[A-Z0-9]{3,4}$'),
  symbol text not null,
  name text not null,
  decimals smallint not null default 2 check (decimals between 0 and 3)
);

create table categories (
  id smallint primary key,
  parent_id smallint references categories(id) on delete restrict,
  name text not null,
  icon text not null,          -- our own icon key, never the original's art
  sort smallint not null default 0
);
create index on categories (parent_id);

create table exchange_rates (
  base text not null references currencies(code) on delete cascade,
  quote text not null references currencies(code) on delete cascade,
  rate numeric(20,10) not null check (rate > 0),
  fetched_at timestamptz not null default now(),
  primary key (base, quote)
);

-- ---------------------------------------------------------------- people

-- A profile exists for everyone who appears in a ledger, including people who
-- were added by email and have not signed up yet (auth_user_id is null).
-- On sign up, a profile with the same verified email is claimed.
create table profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,    -- references auth.users(id) on Supabase
  name text not null check (length(name) between 1 and 80),
  email citext unique,
  phone text unique,
  avatar_path text,
  default_currency text not null default 'USD' references currencies(code) on delete restrict,
  locale text not null default 'en',
  status text not null default 'invited' check (status in ('invited','active','deleted')),
  invited_by uuid references profiles(id) on delete set null,
  notify_email jsonb not null default '{"expense_added":true,"payment":true,"comment":true,"group":true}',
  notify_push jsonb not null default '{"expense_added":true,"payment":true,"comment":true,"group":true}',
  activity_read_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- an invited placeholder needs a way to reach them; a deleted user keeps neither
  constraint reachable check (status = 'deleted' or email is not null or phone is not null or auth_user_id is not null)
);
create index on profiles (invited_by);

create table devices (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  platform text not null check (platform in ('ios','android','web')),
  push_token text not null unique,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on devices (profile_id);

-- user_a < user_b so a pair is stored once
create table friendships (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references profiles(id) on delete cascade,
  user_b uuid not null references profiles(id) on delete cascade,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint ordered check (user_a < user_b),
  unique (user_a, user_b)
);
create index on friendships (user_b);

-- ---------------------------------------------------------------- groups

create table groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  type text not null default 'other' check (type in ('home','trip','couple','other')),
  cover_path text,
  default_currency text not null references currencies(code) on delete restrict,
  simplify_debts boolean not null default true,
  default_split jsonb,         -- {"type":"percent","shares":{"<profile id>":50,...}} or null
  invite_token text not null unique default encode(gen_random_bytes(12), 'hex'),
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table group_members (
  group_id uuid not null references groups(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete restrict,
  added_by uuid references profiles(id) on delete set null,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (group_id, profile_id)
);
create index on group_members (profile_id);

-- ---------------------------------------------------------------- expenses

-- A settle-up payment is an expense with is_payment = true: one payer, one
-- receiver who "owes" the whole amount. Same table, same balance math.
create table expenses (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,     -- generated on the device; makes offline retries safe
  group_id uuid references groups(id) on delete cascade,   -- null = non-group expense
  description text not null check (length(description) between 1 and 120),
  notes text check (length(notes) <= 2000),
  cost bigint not null check (cost > 0),
  currency text not null references currencies(code) on delete restrict,
  category_id smallint references categories(id) on delete set null,
  expense_date date not null,
  split_type text not null default 'equal'
    check (split_type in ('equal','exact','percent','shares','adjustment','itemized','payment')),
  is_payment boolean not null default false,
  payment_method text check (payment_method in ('cash','bank','app','other')),
  repeat_interval text not null default 'never'
    check (repeat_interval in ('never','weekly','fortnightly','monthly','yearly')),
  series_id uuid,              -- every copy made by a recurring rule shares this
  next_repeat_on date,
  receipt_path text,
  created_by uuid not null references profiles(id) on delete restrict,
  updated_by uuid references profiles(id) on delete set null,
  deleted_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (created_by, client_id),
  constraint payment_shape check (is_payment = (split_type = 'payment')),
  constraint repeat_shape check ((repeat_interval = 'never') = (next_repeat_on is null))
);
create index on expenses (group_id, expense_date desc) where deleted_at is null;
create index on expenses (created_by);
create index on expenses (category_id);
create index on expenses (series_id);
create index on expenses (next_repeat_on) where next_repeat_on is not null and deleted_at is null;
create index expenses_search on expenses using gin (description gin_trgm_ops);

-- One row per person in the expense. sum(paid) = sum(owed) = cost, checked
-- by save_expense before commit.
create table expense_shares (
  expense_id uuid not null references expenses(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete restrict,
  paid bigint not null default 0 check (paid >= 0),
  owed bigint not null default 0 check (owed >= 0),
  split_input numeric(12,4),   -- the %, share count or adjustment the user typed
  primary key (expense_id, profile_id)
);
create index on expense_shares (profile_id);

create table expense_items (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references expenses(id) on delete cascade,
  kind text not null default 'item' check (kind in ('item','tax','tip','discount')),
  name text not null,
  amount bigint not null check (amount >= 0),
  assigned_to uuid[] not null default '{}',   -- empty for tax/tip/discount = spread pro rata
  sort smallint not null default 0
);
create index on expense_items (expense_id);

-- Who owes whom, per expense, derived by save_expense. Friend balances and
-- group "original debts" are sums over this table; it is never edited by hand.
create table ledger_entries (
  expense_id uuid not null references expenses(id) on delete cascade,
  group_id uuid references groups(id) on delete cascade,
  debtor uuid not null references profiles(id) on delete restrict,
  creditor uuid not null references profiles(id) on delete restrict,
  currency text not null references currencies(code) on delete restrict,
  amount bigint not null check (amount > 0),
  primary key (expense_id, debtor, creditor),
  constraint not_self check (debtor <> creditor)
);
create index on ledger_entries (debtor, creditor);
create index on ledger_entries (creditor, debtor);
create index on ledger_entries (group_id);

-- Full snapshot on every edit, for the edit history on S20.
create table expense_revisions (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references expenses(id) on delete cascade,
  revised_by uuid references profiles(id) on delete set null,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);
create index on expense_revisions (expense_id, created_at desc);

create table comments (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references expenses(id) on delete cascade,
  author_id uuid references profiles(id) on delete set null,   -- null = system comment
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on comments (expense_id, created_at);
create index on comments (author_id);

-- ---------------------------------------------------------------- activity

create table activity_events (
  id bigint generated always as identity primary key,
  actor_id uuid references profiles(id) on delete set null,
  type text not null check (type in (
    'expense_added','expense_updated','expense_deleted','expense_restored',
    'payment_added','comment_added','member_added','member_removed',
    'group_created','group_updated','group_deleted','group_restored',
    'friend_added','friend_removed','simplify_changed')),
  group_id uuid references groups(id) on delete cascade,
  expense_id uuid references expenses(id) on delete cascade,
  audience uuid[] not null,    -- profile ids who see it in their feed
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on activity_events using gin (audience);
create index on activity_events (group_id, created_at desc);
create index on activity_events (created_at desc);
create index on activity_events (actor_id);
create index on activity_events (expense_id);

-- ---------------------------------------------------------------- helpers

create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger t_profiles before update on profiles for each row execute function touch_updated_at();
create trigger t_groups before update on groups for each row execute function touch_updated_at();
create trigger t_expenses before update on expenses for each row execute function touch_updated_at();

-- The signed-in user's profile id. On Supabase auth.uid() is the auth user.
create or replace function me() returns uuid language sql stable security definer set search_path = public as $$
  select id from profiles where auth_user_id = auth.uid()
$$;

create or replace function is_member(g uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and profile_id = me() and left_at is null)
$$;

-- Can the current user see this expense? Group members, or anyone in a non-group expense.
create or replace function can_see_expense(e uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from expenses x
    where x.id = e and (
      (x.group_id is not null and is_member(x.group_id)) or
      (x.group_id is null and exists (select 1 from expense_shares s where s.expense_id = x.id and s.profile_id = me()))
    ))
$$;

-- ---------------------------------------------------------------- balances

-- Net per person per currency in each group. Positive = is owed money.
create view group_balances with (security_invoker = true) as
select x.group_id, s.profile_id, x.currency, sum(s.paid - s.owed)::bigint as net
from expenses x join expense_shares s on s.expense_id = x.id
where x.deleted_at is null and x.group_id is not null
group by 1, 2, 3;

-- Pairwise balance between two people across every group and non-group expense.
-- amount > 0 means debtor owes creditor that much, after netting both directions.
create view pair_balances with (security_invoker = true) as
with d as (
  select l.debtor, l.creditor, l.currency, l.amount
  from ledger_entries l join expenses x on x.id = l.expense_id
  where x.deleted_at is null
), n as (
  select least(debtor, creditor) as a, greatest(debtor, creditor) as b, currency,
         sum(case when debtor < creditor then amount else -amount end) as a_owes_b
  from d group by 1, 2, 3
)
select a, b, currency, a_owes_b from n where a_owes_b <> 0;

-- Simplified transfers for one group and currency: greedy, largest debtor pays
-- largest creditor. Totals never change; at most n-1 transfers.
create or replace function simplified_debts(g uuid)
returns table (debtor uuid, creditor uuid, currency text, amount bigint)
language plpgsql stable security invoker set search_path = public as $$
declare
  cur text; ids uuid[]; nets bigint[]; n int; i int; di int; ci int; pay bigint;
begin
  for cur in select distinct gb.currency from group_balances gb where gb.group_id = g and gb.net <> 0 order by 1 loop
    select array_agg(gb.profile_id order by gb.profile_id), array_agg(gb.net order by gb.profile_id)
      into ids, nets from group_balances gb where gb.group_id = g and gb.currency = cur and gb.net <> 0;
    n := array_length(ids, 1);
    loop
      di := null; ci := null;
      for i in 1..n loop
        if nets[i] < 0 and (di is null or nets[i] < nets[di]) then di := i; end if;
        if nets[i] > 0 and (ci is null or nets[i] > nets[ci]) then ci := i; end if;
      end loop;
      exit when di is null or ci is null;
      pay := least(-nets[di], nets[ci]);
      debtor := ids[di]; creditor := ids[ci]; currency := cur; amount := pay;
      return next;
      nets[di] := nets[di] + pay;
      nets[ci] := nets[ci] - pay;
    end loop;
  end loop;
end $$;

-- ---------------------------------------------------------------- writes

-- Split `total` into parts proportional to `weights`, in whole minor units.
-- Largest remainder method; ties go to the earlier position, so callers sort
-- participants by profile id to make it deterministic.
create or replace function allocate(total bigint, weights numeric[])
returns bigint[] language plpgsql immutable as $$
declare
  n int := coalesce(array_length(weights, 1), 0);
  wsum numeric := 0; out bigint[] := '{}'; rem numeric[] := '{}';
  given bigint := 0; i int; best int;
begin
  if n = 0 then return out; end if;
  for i in 1..n loop wsum := wsum + weights[i]; end loop;
  if wsum <= 0 then raise exception 'weights must add up to more than zero'; end if;
  for i in 1..n loop
    out := out || floor(total * weights[i] / wsum)::bigint;
    rem := rem || (total * weights[i] / wsum - floor(total * weights[i] / wsum));
    given := given + out[i];
  end loop;
  while given < total loop
    best := 1;
    for i in 2..n loop if rem[i] > rem[best] then best := i; end if; end loop;
    out[best] := out[best] + 1; rem[best] := -1; given := given + 1;
  end loop;
  return out;
end $$;

-- Rebuild the pairwise ledger for one expense: each person's net debt is
-- spread over the people who are owed, in proportion to what they are owed.
create or replace function rebuild_ledger(e uuid) returns void language plpgsql security definer set search_path = public as $$
declare
  x expenses%rowtype; deb record; cred_ids uuid[]; cred_w numeric[]; parts bigint[]; i int;
begin
  select * into x from expenses where id = e;
  delete from ledger_entries where expense_id = e;
  select array_agg(profile_id order by profile_id), array_agg((paid - owed)::numeric order by profile_id)
    into cred_ids, cred_w
    from expense_shares where expense_id = e and paid > owed;
  if cred_ids is null then return; end if;
  for deb in select profile_id, owed - paid as amt from expense_shares
             where expense_id = e and owed > paid order by profile_id loop
    parts := allocate(deb.amt, cred_w);
    for i in 1..array_length(cred_ids, 1) loop
      if parts[i] > 0 then
        insert into ledger_entries (expense_id, group_id, debtor, creditor, currency, amount)
        values (e, x.group_id, deb.profile_id, cred_ids[i], x.currency, parts[i]);
      end if;
    end loop;
  end loop;
end $$;

-- Create or update an expense in one transaction.
-- p = {client_id, id?, group_id?, description, notes?, cost, currency,
--      category_id?, expense_date, split_type, payment_method?, repeat_interval?,
--      receipt_path?, shares: [{profile_id, paid, owed, split_input?}], items?: [...]}
-- The client computes paid and owed (same rounding as allocate()); the server
-- re-checks every rule and refuses anything that does not add up.
create or replace function save_expense(p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare
  uid uuid := me(); eid uuid; old_row expenses%rowtype; is_new boolean;
  g uuid := nullif(p->>'group_id','')::uuid; total bigint := (p->>'cost')::bigint;
  sum_paid bigint; sum_owed bigint; n int; outsider int; audience uuid[]; stype text := p->>'split_type';
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if g is not null and not is_member(g) then raise exception 'not a member of this group' using errcode = '42501'; end if;

  -- idempotent retry from an offline device: same client_id returns the same expense
  select id into eid from expenses where created_by = uid and client_id = (p->>'client_id')::uuid;
  if eid is not null and p->>'id' is null then return eid; end if;

  select coalesce(sum((s->>'paid')::bigint),0), coalesce(sum((s->>'owed')::bigint),0), count(*)
    into sum_paid, sum_owed, n from jsonb_array_elements(p->'shares') s;
  if n < 2 then raise exception 'an expense needs at least two people' using errcode = '22023'; end if;
  if sum_paid <> total or sum_owed <> total then
    raise exception 'shares do not add up: paid %, owed %, cost %', sum_paid, sum_owed, total using errcode = '22023';
  end if;
  if g is not null then
    select count(*) into outsider from jsonb_array_elements(p->'shares') s
      where not exists (select 1 from group_members m where m.group_id = g and m.profile_id = (s->>'profile_id')::uuid and m.left_at is null);
    if outsider > 0 then raise exception 'everyone in the expense must be in the group' using errcode = '22023'; end if;
  elsif not exists (select 1 from jsonb_array_elements(p->'shares') s where (s->>'profile_id')::uuid = uid) then
    raise exception 'you must be part of a non-group expense' using errcode = '42501';
  end if;

  is_new := p->>'id' is null;
  if is_new then
    insert into expenses (client_id, group_id, description, notes, cost, currency, category_id, expense_date,
                          split_type, is_payment, payment_method, repeat_interval, series_id, next_repeat_on,
                          receipt_path, created_by)
    values ((p->>'client_id')::uuid, g, p->>'description', p->>'notes', total, p->>'currency',
            nullif(p->>'category_id','')::smallint, (p->>'expense_date')::date, stype, stype = 'payment',
            p->>'payment_method', coalesce(p->>'repeat_interval','never'),
            case when coalesce(p->>'repeat_interval','never') <> 'never' then gen_random_uuid() end,
            case coalesce(p->>'repeat_interval','never')
              when 'weekly' then (p->>'expense_date')::date + 7
              when 'fortnightly' then (p->>'expense_date')::date + 14
              when 'monthly' then ((p->>'expense_date')::date + interval '1 month')::date
              when 'yearly' then ((p->>'expense_date')::date + interval '1 year')::date
            end,
            p->>'receipt_path', uid)
    returning id into eid;
  else
    eid := (p->>'id')::uuid;
    select * into old_row from expenses where id = eid for update;
    if not found or not can_see_expense(eid) then raise exception 'expense not found' using errcode = 'P0002'; end if;
    if old_row.group_id is distinct from g then raise exception 'cannot move an expense between groups' using errcode = '22023'; end if;
    insert into expense_revisions (expense_id, revised_by, snapshot)
      values (eid, uid, to_jsonb(old_row) || jsonb_build_object('shares',
        (select jsonb_agg(to_jsonb(s)) from expense_shares s where s.expense_id = eid)));
    update expenses set description = p->>'description', notes = p->>'notes', cost = total,
      currency = p->>'currency', category_id = nullif(p->>'category_id','')::smallint,
      expense_date = (p->>'expense_date')::date, split_type = stype, is_payment = stype = 'payment',
      payment_method = p->>'payment_method', receipt_path = p->>'receipt_path', updated_by = uid
      where id = eid;
    delete from expense_shares where expense_id = eid;
    delete from expense_items where expense_id = eid;
  end if;

  insert into expense_shares (expense_id, profile_id, paid, owed, split_input)
    select eid, (s->>'profile_id')::uuid, (s->>'paid')::bigint, (s->>'owed')::bigint, nullif(s->>'split_input','')::numeric
    from jsonb_array_elements(p->'shares') s;
  insert into expense_items (expense_id, kind, name, amount, assigned_to, sort)
    select eid, coalesce(i->>'kind','item'), i->>'name', (i->>'amount')::bigint,
           coalesce(array(select jsonb_array_elements_text(i->'assigned_to'))::uuid[], '{}'), (ord - 1)::smallint
    from jsonb_array_elements(coalesce(p->'items','[]')) with ordinality as t(i, ord);
  perform rebuild_ledger(eid);

  if g is not null then
    select array_agg(profile_id) into audience from group_members where group_id = g and left_at is null;
  else
    select array_agg(profile_id) into audience from expense_shares where expense_id = eid;
  end if;
  insert into activity_events (actor_id, type, group_id, expense_id, audience, payload)
  values (uid,
          case when stype = 'payment' then 'payment_added' when is_new then 'expense_added' else 'expense_updated' end,
          g, eid, audience, jsonb_build_object('description', p->>'description', 'cost', total, 'currency', p->>'currency'));
  return eid;
end $$;

create or replace function delete_expense(e uuid, restore boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare x expenses%rowtype; audience uuid[];
begin
  select * into x from expenses where id = e for update;
  if not found or not can_see_expense(e) then raise exception 'expense not found' using errcode = 'P0002'; end if;
  update expenses set deleted_at = case when restore then null else now() end,
                      deleted_by = case when restore then null else me() end where id = e;
  select coalesce(array_agg(profile_id), '{}') into audience from (
    select profile_id from group_members where group_id = x.group_id and left_at is null
    union select profile_id from expense_shares where expense_id = e) a;
  insert into activity_events (actor_id, type, group_id, expense_id, audience, payload)
  values (me(), case when restore then 'expense_restored' else 'expense_deleted' end, x.group_id, e, audience,
          jsonb_build_object('description', x.description));
end $$;

-- Recurring bills. Run daily by pg_cron. The original expense holds the rule;
-- each due date gets a plain copy (same series_id), then the rule moves on.
-- Catches up if the job missed days. Skips series whose people left the group.
create or replace function run_recurring(today date default current_date) returns int
language plpgsql security definer set search_path = public as $$
declare x expenses%rowtype; new_id uuid; made int := 0; audience uuid[];
begin
  for x in select * from expenses where next_repeat_on <= today and deleted_at is null
           order by next_repeat_on for update skip locked loop
    while x.next_repeat_on <= today loop
      if x.group_id is not null and exists (
        select 1 from expense_shares s where s.expense_id = x.id and not exists (
          select 1 from group_members m where m.group_id = x.group_id and m.profile_id = s.profile_id and m.left_at is null)) then
        update expenses set repeat_interval = 'never', next_repeat_on = null where id = x.id;
        exit;
      end if;
      insert into expenses (client_id, group_id, description, notes, cost, currency, category_id, expense_date,
                            split_type, is_payment, series_id, created_by)
      values (gen_random_uuid(), x.group_id, x.description, x.notes, x.cost, x.currency, x.category_id,
              x.next_repeat_on, x.split_type, false, x.series_id, x.created_by)
      returning id into new_id;
      insert into expense_shares (expense_id, profile_id, paid, owed, split_input)
        select new_id, profile_id, paid, owed, split_input from expense_shares where expense_id = x.id;
      perform rebuild_ledger(new_id);
      select coalesce(array_agg(profile_id), '{}') into audience from expense_shares where expense_id = new_id;
      insert into activity_events (actor_id, type, group_id, expense_id, audience, payload)
      values (null, 'expense_added', x.group_id, new_id, audience,
              jsonb_build_object('description', x.description, 'cost', x.cost, 'currency', x.currency, 'recurring', true));
      made := made + 1;
      x.next_repeat_on := case x.repeat_interval
        when 'weekly' then x.next_repeat_on + 7
        when 'fortnightly' then x.next_repeat_on + 14
        when 'monthly' then (x.expense_date + (interval '1 month' * (1 + (select count(*) from expenses c where c.series_id = x.series_id and c.id <> x.id))))::date
        when 'yearly' then (x.next_repeat_on + interval '1 year')::date
      end;
      update expenses set next_repeat_on = x.next_repeat_on where id = x.id;
    end loop;
  end loop;
  return made;
end $$;

-- Remove a member only when every currency nets to zero for them in the group.
create or replace function remove_member(g uuid, who uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_member(g) then raise exception 'not a member of this group' using errcode = '42501'; end if;
  if exists (select 1 from group_balances where group_id = g and profile_id = who and net <> 0) then
    raise exception 'settle up first: this person still has a balance in the group' using errcode = '22023';
  end if;
  update group_members set left_at = now() where group_id = g and profile_id = who;
  insert into activity_events (actor_id, type, group_id, audience, payload)
  select me(), 'member_removed', g, array_agg(profile_id) || who, jsonb_build_object('profile_id', who)
  from group_members where group_id = g and left_at is null;
end $$;

-- Create a group with its members in one go (the creator is always a member).
create or replace function create_group(p_name text, p_type text, p_currency text, p_members uuid[] default '{}')
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := me(); g uuid;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  insert into groups (name, type, default_currency, created_by) values (p_name, p_type, p_currency, uid) returning id into g;
  insert into group_members (group_id, profile_id, added_by)
    select g, m, uid from (select uid as m union select unnest(p_members)) x;
  insert into activity_events (actor_id, type, group_id, audience, payload)
  select uid, 'group_created', g, array_agg(profile_id), jsonb_build_object('name', p_name)
  from group_members where group_id = g;
  return g;
end $$;

-- Add someone to a group you are in.
create or replace function add_member(g uuid, who uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_member(g) then raise exception 'not a member of this group' using errcode = '42501'; end if;
  insert into group_members (group_id, profile_id, added_by) values (g, who, me())
    on conflict (group_id, profile_id) do update set left_at = null;
  insert into activity_events (actor_id, type, group_id, audience, payload)
  select me(), 'member_added', g, array_agg(profile_id), jsonb_build_object('profile_id', who)
  from group_members where group_id = g and left_at is null;
end $$;

-- Join with an invite link. Re-joining after leaving is allowed.
create or replace function join_group(token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare g uuid; uid uuid := me();
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select id into g from groups where invite_token = token and deleted_at is null;
  if g is null then raise exception 'this invite link is not valid any more' using errcode = 'P0002'; end if;
  insert into group_members (group_id, profile_id) values (g, uid)
    on conflict (group_id, profile_id) do update set left_at = null;
  insert into activity_events (actor_id, type, group_id, audience, payload)
  select uid, 'member_added', g, array_agg(profile_id), jsonb_build_object('profile_id', uid)
  from group_members where group_id = g and left_at is null;
  return g;
end $$;

-- Called once after sign up: claim the invited placeholder with this verified
-- email, or create a fresh profile. Returns the profile id.
create or replace function claim_profile(verified_email text, display_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  select id into pid from profiles where auth_user_id = auth.uid();
  if pid is not null then return pid; end if;
  update profiles set auth_user_id = auth.uid(), status = 'active'
    where email = verified_email and auth_user_id is null and status = 'invited'
    returning id into pid;
  if pid is null then
    insert into profiles (auth_user_id, name, email, status)
    values (auth.uid(), display_name, verified_email, 'active') returning id into pid;
  end if;
  return pid;
end $$;

-- Account deletion keeps the ledger intact for everyone else: the profile is
-- scrubbed to "Deleted user", the login is removed by the Edge Function.
create or replace function scrub_profile() returns void
language plpgsql security definer set search_path = public as $$
begin
  update profiles set name = 'Deleted user', email = null, phone = null, avatar_path = null,
    auth_user_id = null, status = 'deleted' where id = me();
end $$;

-- ---------------------------------------------------------------- row level security

alter table profiles enable row level security;
alter table devices enable row level security;
alter table friendships enable row level security;
alter table groups enable row level security;
alter table group_members enable row level security;
alter table expenses enable row level security;
alter table expense_shares enable row level security;
alter table expense_items enable row level security;
alter table ledger_entries enable row level security;
alter table expense_revisions enable row level security;
alter table comments enable row level security;
alter table activity_events enable row level security;
alter table currencies enable row level security;
alter table categories enable row level security;
alter table exchange_rates enable row level security;

create policy read_all on currencies for select using (true);
create policy read_all on categories for select using (true);
create policy read_all on exchange_rates for select using (true);

-- You can see yourself, your friends, and people in your groups.
create policy see_people on profiles for select using (
  id = me()
  or exists (select 1 from friendships f where f.deleted_at is null and
             ((f.user_a = me() and f.user_b = profiles.id) or (f.user_b = me() and f.user_a = profiles.id)))
  or exists (select 1 from group_members a join group_members b on a.group_id = b.group_id
             where a.profile_id = me() and b.profile_id = profiles.id)
);
create policy edit_self on profiles for update using (id = me()) with check (id = me());

create policy own_devices on devices for all using (profile_id = me()) with check (profile_id = me());

create policy see_friendships on friendships for select using (user_a = me() or user_b = me());
create policy add_friendships on friendships for insert with check ((user_a = me() or user_b = me()) and created_by = me());
create policy end_friendships on friendships for update using (user_a = me() or user_b = me());

-- Groups and members are created through create_group / add_member / join_group.
create policy see_groups on groups for select using (is_member(id));
create policy edit_groups on groups for update using (is_member(id));   -- any member, like the original

create policy see_members on group_members for select using (is_member(group_id));

-- Expense writes only through save_expense / delete_expense (no insert/update policies).
create policy see_expenses on expenses for select using (can_see_expense(id));
create policy see_shares on expense_shares for select using (can_see_expense(expense_id));
create policy see_items on expense_items for select using (can_see_expense(expense_id));
create policy see_ledger on ledger_entries for select using (debtor = me() or creditor = me() or can_see_expense(expense_id));
create policy see_revisions on expense_revisions for select using (can_see_expense(expense_id));

create policy see_comments on comments for select using (can_see_expense(expense_id));
create policy add_comments on comments for insert with check (author_id = me() and can_see_expense(expense_id));
create policy delete_own_comments on comments for update using (author_id = me());

create policy my_feed on activity_events for select using (me() = any (audience));
