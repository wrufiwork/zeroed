-- Deleting an account must also remove the payment details people chose to
-- show (PayPal, Venmo, UPI, other), added in 0004 after scrub_profile was
-- written. Also clears them from accounts already deleted.
create or replace function scrub_profile() returns void
language plpgsql security definer set search_path = public as $$
begin
  update profiles set name = 'Deleted user', email = null, phone = null, avatar_path = null,
    pay_handles = '{}', auth_user_id = null, status = 'deleted' where id = me();
end $$;

update profiles set pay_handles = '{}' where status = 'deleted' and pay_handles <> '{}';
