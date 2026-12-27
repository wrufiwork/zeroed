-- Remove the data left by automated test runs and guest (no email) try-outs,
-- keeping everything that belongs to a real account: one with an email that
-- is not a zeroed.test+ address. Run by hand in the SQL editor.
-- Safe to run again: it only ever touches test and guest accounts and data no
-- real account is part of. All or nothing: one transaction.

begin;

create temp table t_users on commit drop as
  select u.id from auth.users u
  where u.email like 'zeroed.test+%' or u.is_anonymous; -- test accounts, and guest try-outs (owner asked 2026-10-12)

-- People to keep: every signed-up person who is not a test account.
create temp table t_keep on commit drop as
  select p.id from profiles p where p.auth_user_id is not null and p.auth_user_id not in (select id from t_users);

-- Groups with none of the kept people in them, and expenses outside groups with none of them in it.
create temp table t_groups on commit drop as
  select g.id from groups g
  where not exists (select 1 from group_members m where m.group_id = g.id and m.profile_id in (select id from t_keep));
create temp table t_expenses on commit drop as
  select x.id from expenses x
  where x.group_id is null
    and not exists (select 1 from expense_shares s where s.expense_id = x.id and s.profile_id in (select id from t_keep))
    and x.created_by not in (select id from t_keep);

delete from expenses where id in (select id from t_expenses);
delete from expenses where group_id in (select id from t_groups);
delete from groups where id in (select id from t_groups);

-- Feed lines that were only about test people.
delete from activity_events a
  where a.group_id is null and a.expense_id is null and not (a.audience && array(select id from t_keep));

-- Test people no longer in anything (friendships, requests, blocks and reports go with them).
delete from profiles p
  where p.id not in (select id from t_keep)
    and not exists (select 1 from group_members m where m.profile_id = p.id)
    and not exists (select 1 from expense_shares s where s.profile_id = p.id)
    and not exists (select 1 from expenses x where x.created_by = p.id)
    and not exists (select 1 from ledger_entries l where l.debtor = p.id or l.creditor = p.id);

-- Finally the test sign-ins themselves.
delete from auth.users where id in (select id from t_users);

select (select count(*) from auth.users) as users_left, (select count(*) from groups) as groups_left,
       (select count(*) from expenses) as expenses_left, (select count(*) from profiles) as profiles_left;

commit;
