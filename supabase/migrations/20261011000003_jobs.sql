-- zeroed: daily recurring bills and realtime. Supabase only (pg_cron).
-- Works on the free plan with no secrets. Notifications and the server-side
-- rate job are in supabase/optional/notify.sql, for when email is set up.

create extension if not exists pg_cron;

-- One row per activity event already sent, so a retried webhook never notifies twice.
create table if not exists notification_log (
  activity_id bigint primary key references activity_events(id) on delete cascade,
  sent_at timestamptz not null default now()
);
alter table notification_log enable row level security; -- no policies: server only

-- Invites sent per person per day, for the rate limit in the invite function.
create table if not exists invite_log (
  id bigint generated always as identity primary key,
  sender uuid not null references profiles(id) on delete cascade,
  email citext not null,
  sent_at timestamptz not null default now()
);
create index if not exists invite_log_sender on invite_log (sender, sent_at desc);
alter table invite_log enable row level security;

-- Daily job, in UTC: copy recurring bills that came due.
select cron.schedule('zeroed-recurring', '30 0 * * *', $$select public.run_recurring()$$);

-- Realtime: the app listens for new activity it is allowed to see (RLS applies).
alter publication supabase_realtime add table activity_events;
