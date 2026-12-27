-- Importing a Splitwise export: many expenses in a few calls. Each one goes
-- through save_expense_v2, so every check and the ledger stay the same as a
-- normal save, and retries are safe (same client_id = same expense). The feed
-- gets one "imported N expenses" line instead of one line per expense.
create or replace function import_expenses(g uuid, items jsonb, done_total int default null, source text default 'Splitwise')
returns int
language plpgsql security definer set search_path = public as $$
declare uid uuid := me(); it jsonb; n int := 0; ids uuid[] := '{}'; aud uuid[];
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if g is null or not is_member(g) then raise exception 'not a member of this group' using errcode = '42501'; end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 200 then
    raise exception 'send at most 200 expenses at a time' using errcode = '22023';
  end if;
  for it in select value from jsonb_array_elements(items) loop
    ids := ids || save_expense_v2(it || jsonb_build_object('group_id', g));
    n := n + 1;
  end loop;
  delete from activity_events
    where actor_id = uid and expense_id = any (ids) and type in ('expense_added', 'payment_added');
  if done_total is not null then
    select coalesce(array_agg(profile_id), '{}') into aud from group_members where group_id = g and left_at is null;
    insert into activity_events (actor_id, type, group_id, audience, payload)
    values (uid, 'group_updated', g, aud, jsonb_build_object('imported', done_total, 'source', left(source, 40)));
  end if;
  return n;
end $$;

revoke execute on function import_expenses(uuid, jsonb, int, text) from public, anon;
grant execute on function import_expenses(uuid, jsonb, int, text) to authenticated;
