-- Several accounts per network (e.g. 3 TikTok accounts), limited per plan.

-- 1. Plan limit: connected accounts per workspace (Free: 3; paid plans will raise it).
alter table public.profiles add column if not exists account_limit int not null default 3;

-- Users must not edit their own plan or limits: only the columns the app writes stay updatable.
revoke update on public.profiles from authenticated, anon;
grant update (display_name, email, avatar_url, notify_publish, notify_failure, onboarding_completed, preferences, updated_at)
  on public.profiles to authenticated;

-- 2. One row per connected identity instead of one per network.
alter table public.social_accounts drop constraint if exists social_accounts_user_id_platform_key;
create unique index if not exists social_accounts_identity
  on public.social_accounts (user_id, platform, platform_user_id);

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
  select coalesce(account_limit, 3) into lim from public.profiles where id = new.user_id;
  -- Reconnecting an account already counted does not take a new slot.
  select count(*) into n from public.social_accounts
    where user_id = new.user_id and connected and id <> new.id
      and not (platform = new.platform and platform_user_id is not distinct from new.platform_user_id);
  if n >= coalesce(lim, 3) then
    raise exception 'ACCOUNT_LIMIT:%', coalesce(lim, 3);
  end if;
  return new;
end;
$$;

drop trigger if exists social_accounts_limit on public.social_accounts;
create trigger social_accounts_limit
  before insert or update of connected on public.social_accounts
  for each row execute function public.enforce_account_limit();

-- 3. Each channel post targets one account.
alter table public.platform_posts
  add column if not exists account_id uuid references public.social_accounts(id) on delete set null;

update public.platform_posts pp
set account_id = sa.id
from public.posts p, public.social_accounts sa
where pp.post_id = p.id
  and sa.user_id = p.user_id
  and sa.platform = pp.platform
  and pp.account_id is null;

alter table public.platform_posts drop constraint if exists platform_posts_post_id_platform_key;
create unique index if not exists platform_posts_post_account
  on public.platform_posts (post_id, platform, account_id);
create index if not exists platform_posts_account on public.platform_posts (account_id);
