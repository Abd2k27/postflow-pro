-- Daily AI assistant usage per user (written by the ai-assist edge function only).
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  count integer not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
-- Users can see their own count (to show "x left today"); nobody writes from the browser.
create policy "Own usage" on public.ai_usage for select using (auth.uid() = user_id);

-- Atomically take one AI request from today's allowance; returns the new count, or null if the limit is reached.
create or replace function public.take_ai_request(p_user uuid, p_limit integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  insert into public.ai_usage (user_id, day, count) values (p_user, current_date, 1)
  on conflict (user_id, day) do update set count = ai_usage.count + 1
    where ai_usage.count < p_limit
  returning count into v_count;
  return v_count;
end;
$$;
revoke all on function public.take_ai_request(uuid, integer) from public, anon, authenticated;
