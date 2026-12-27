-- zeroed, optional: push and email notifications, and the daily rate job on the server.
-- Not part of the $0 plan. Run in the SQL editor once Resend (and a domain) are set up,
-- after storing two secrets in the vault:
--   select vault.create_secret('https://YOUR-PROJECT.supabase.co', 'project_url');
--   select vault.create_secret('YOUR-SERVICE-ROLE-KEY', 'service_role_key');
-- Without this, the app fetches exchange rates itself and sends no emails.

create extension if not exists pg_net;

-- Call an Edge Function with the service key from the vault.
create or replace function call_function(fn text, body jsonb) returns bigint
language sql security definer set search_path = public as $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/' || fn,
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')),
    body := body);
$$;
revoke execute on function call_function(text, jsonb) from public, anon, authenticated;

-- Every new activity event goes to the notify function (push + email by preference).
create or replace function notify_activity() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform call_function('notify', jsonb_build_object('record', to_jsonb(new)));
  return new;
end $$;
drop trigger if exists t_notify on activity_events;
create trigger t_notify after insert on activity_events for each row execute function notify_activity();

-- Daily rate refresh, in UTC.
select cron.schedule('zeroed-rates', '0 2 * * *', $$select public.call_function('fetch-rates', '{}'::jsonb)$$);
