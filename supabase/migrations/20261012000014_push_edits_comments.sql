-- Notifications for edits, deletes and comments too (needs pg_net, Supabase only).

-- ---------------------------------------------------------------- push for edits, deletes, comments
create or replace function push_activity() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.type in ('expense_added', 'expense_updated', 'expense_deleted', 'comment_added', 'payment_added', 'member_added',
                  'group_created', 'friend_requested', 'friend_added', 'payment_reminder') then
    perform net.http_post(
      url := 'https://smlomoouhscefggzoafs.supabase.co/functions/v1/push',
      body := jsonb_build_object('id', new.id),
      headers := jsonb_build_object('Content-Type', 'application/json'));
  end if;
  return new;
end $$;
