-- Push notifications: needs pg_net (Supabase only), so it lives on its own.
-- ---------------------------------------------------------------- push on new activity
-- Each new feed line is handed to the push function by id. The function only
-- acts on real, recent, not yet pushed lines, so no secret is needed to call it.
create extension if not exists pg_net;

create or replace function push_activity() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.type in ('expense_added', 'payment_added', 'member_added', 'group_created', 'friend_requested', 'friend_added', 'payment_reminder') then
    perform net.http_post(
      url := 'https://smlomoouhscefggzoafs.supabase.co/functions/v1/push',
      body := jsonb_build_object('id', new.id),
      headers := jsonb_build_object('Content-Type', 'application/json'));
  end if;
  return new;
end $$;

drop trigger if exists t_push_activity on activity_events;
create trigger t_push_activity after insert on activity_events for each row execute function push_activity();
