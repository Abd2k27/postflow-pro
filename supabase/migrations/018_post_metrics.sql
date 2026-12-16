-- Post insights: likes / comments / shares per published channel post, refreshed by the
-- refresh-metrics edge function (every 6 hours by cron, or on demand from the app).
alter table public.platform_posts add column if not exists metrics jsonb;
alter table public.platform_posts add column if not exists metrics_updated_at timestamptz;

select cron.schedule('refresh-post-metrics', '15 */6 * * *', $$ select public.invoke_edge_function('refresh-metrics') $$);
