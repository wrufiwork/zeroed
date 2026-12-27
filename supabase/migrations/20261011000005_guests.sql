-- Guests: Supabase anonymous sign-ins. A guest is a real login with no email,
-- so their groups sync and invite links work. Later they add an email and a
-- password (auth.updateUser) and call attach_email() to keep everything.

-- claim_profile: confirmed email as before, or an anonymous login (no email).
create or replace function claim_profile(display_name text, currency text default 'USD') returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; mail text; anon boolean;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select id into pid from profiles where auth_user_id = auth.uid();
  if pid is not null then return pid; end if;
  select coalesce(u.is_anonymous, false), case when u.email_confirmed_at is not null then u.email end
    into anon, mail from auth.users u where u.id = auth.uid();
  if anon then
    insert into profiles (auth_user_id, name, email, status, default_currency)
    values (auth.uid(), coalesce(nullif(left(trim(display_name), 60), ''), 'Guest'), null, 'active',
            case when exists (select 1 from currencies where code = currency) then currency else 'USD' end)
    returning id into pid;
    return pid;
  end if;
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

-- After a guest saves their account: copy the now confirmed login email onto
-- their profile. If a friend had already added that email as a placeholder,
-- the placeholder's expenses and groups move to the guest.
create or replace function attach_email() returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := me(); mail text; ph profiles%rowtype;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select u.email into mail from auth.users u
    where u.id = auth.uid() and u.email_confirmed_at is not null and not coalesce(u.is_anonymous, false);
  if mail is null then raise exception 'add an email and password first' using errcode = '42501'; end if;
  if exists (select 1 from profiles where id = uid and email = mail) then return; end if;
  select * into ph from profiles where email = mail and id <> uid for update;
  if found then
    if ph.status <> 'invited' or ph.auth_user_id is not null then
      raise exception 'that email already has an account' using errcode = '23505';
    end if;
    if exists (select 1 from expense_shares a join expense_shares b on a.expense_id = b.expense_id
               where a.profile_id = uid and b.profile_id = ph.id) then
      -- Both appear in one expense: keep them apart, just free the email.
      update profiles set email = null where id = ph.id;
    else
      update expense_shares set profile_id = uid where profile_id = ph.id;
      update ledger_entries set debtor = uid where debtor = ph.id;
      update ledger_entries set creditor = uid where creditor = ph.id;
      update expenses set created_by = uid where created_by = ph.id;
      delete from group_members g where g.profile_id = ph.id
        and exists (select 1 from group_members m where m.group_id = g.group_id and m.profile_id = uid);
      update group_members set profile_id = uid where profile_id = ph.id;
      update activity_events set audience = array_replace(audience, ph.id, uid) where ph.id = any (audience);
      update profiles set status = 'deleted', email = null, name = ph.name || ' (claimed)' where id = ph.id;
    end if;
  end if;
  update profiles set email = mail where id = uid;
end $$;

revoke execute on function attach_email() from public, anon;
grant execute on function attach_email() to authenticated;
