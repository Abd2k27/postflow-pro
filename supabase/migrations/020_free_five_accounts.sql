-- Free plan: 5 connected accounts during early access (was 3).
alter table public.profiles alter column account_limit set default 5;
update public.profiles set account_limit = 5 where account_limit < 5;

create or replace function public.enforce_account_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim int;
  n int;
begin
  if new.connected is not true then return new; end if;
  if tg_op = 'UPDATE' and old.connected is true then return new; end if;
  select coalesce(account_limit, 5) into lim from public.profiles where id = new.user_id;
  -- Reconnecting an account already counted does not take a new slot.
  select count(*) into n from public.social_accounts
    where user_id = new.user_id and connected and id <> new.id
      and not (platform = new.platform and platform_user_id is not distinct from new.platform_user_id);
  if n >= coalesce(lim, 5) then
    raise exception 'ACCOUNT_LIMIT:%', coalesce(lim, 5);
  end if;
  return new;
end;
$$;
