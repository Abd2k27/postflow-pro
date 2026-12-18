import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { BarChart3, Clock, Eye, Heart, Info, Loader2, MessageCircle, RefreshCw, Repeat2, Send, Trophy, Users } from 'lucide-react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { AiAskBar } from '@/components/AiAskBar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { MediaThumb } from '@/components/MediaThumb';
import { MetricsLine } from '@/components/MetricsLine';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { usePosts } from '@/hooks/usePosts';
import { useAccounts } from '@/hooks/useAccounts';
import { INSIGHT_PLATFORMS, interactions, postMetrics, useRefreshMetrics } from '@/hooks/useInsights';
import { useCurrentWorkspace } from '@/contexts/WorkspaceContext';
import { FOLLOWER_PLATFORMS, growthByChannel, useFollowerCounts } from '@/hooks/useFollowers';
import { FollowerGrowth } from '@/components/FollowerGrowth';
import { channelLabel } from '@/lib/channels';
import { format } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { PLATFORM_CONFIG, type Post } from '@/types/post';

const RANGES = [7, 30, 90] as const;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_PARTS: { id: string; label: string; from: number; to: number }[] = [
  { id: 'morning', label: 'Morning (6–12h)', from: 6, to: 12 },
  { id: 'afternoon', label: 'Afternoon (12–18h)', from: 12, to: 18 },
  { id: 'evening', label: 'Evening (18–24h)', from: 18, to: 24 },
  { id: 'night', label: 'Night (0–6h)', from: 0, to: 6 },
];

function publishedAt(post: Post): Date | null {
  const d = post.platformPosts.map((pp) => pp.publishedAt).filter(Boolean).sort()[0];
  return d ? new Date(d) : null;
}

function Kpi({ label, value, icon: Icon, tone }: { label: string; value: string | number; icon: typeof Heart; tone: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-border/80 bg-card p-3 shadow-soft sm:p-5">
      <span className={cn('flex h-8 w-8 items-center justify-center rounded-xl sm:h-9 sm:w-9', tone)}>
        <Icon className="h-4 w-4" />
      </span>
      <p className="mt-2 truncate text-xl font-semibold sm:mt-3 sm:text-2xl">{value}</p>
      <p className="text-xs leading-tight text-muted-foreground">{label}</p>
    </div>
  );
}

function Bars({ rows }: { rows: { label: string; value: number; count: number }[] }) {
  const { t } = useTranslation();
  const max = Math.max(...rows.map((r) => r.value), 1);
  const best = rows.reduce((b, r) => (r.value > b.value ? r : b), rows[0]);
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-3 text-xs">
          <span className="w-24 shrink-0 truncate text-muted-foreground sm:w-36">{r.label}</span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className={cn('h-full rounded-full', r === best && r.value > 0 ? 'bg-primary' : 'bg-primary/40')}
              style={{ width: `${(r.value / max) * 100}%` }}
            />
          </div>
          <span className="w-20 shrink-0 text-right tabular-nums">
            {r.count ? r.value.toFixed(1) : '–'}
            <span className="text-muted-foreground"> · {t('{{count}} posts', { count: r.count })}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

export default function Insights() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = useCurrentWorkspace();
  const [range, setRange] = useState<(typeof RANGES)[number]>(30);
  const { data: posts, isLoading } = usePosts();
  const { data: accounts } = useAccounts();
  const refresh = useRefreshMetrics();

  const connectedInsight = (accounts ?? []).filter((a) => a.connected && a.connectionMode !== 'reminder' && INSIGHT_PLATFORMS.includes(a.platform));
  const followerAccounts = useMemo(() => (accounts ?? []).filter((a) => a.connected && a.connectionMode !== 'reminder' && FOLLOWER_PLATFORMS.includes(a.platform)), [accounts]);
  const { data: followerCounts, isLoading: followersLoading } = useFollowerCounts(range, followerAccounts);
  const growth = useMemo(() => growthByChannel(followerAccounts, followerCounts), [followerAccounts, followerCounts]);

  const stats = useMemo(() => {
    const since = Date.now() - range * 86400_000;
    const published = (posts ?? [])
      .map((p) => ({ post: p, at: publishedAt(p), metrics: postMetrics(p) }))
      .filter((x) => x.at && x.at.getTime() >= since);
    const measured = published.filter((x) => x.metrics);
    const total = measured.reduce(
      (a, x) => ({
        likes: a.likes + x.metrics!.likes,
        comments: a.comments + x.metrics!.comments,
        shares: a.shares + (x.metrics!.shares ?? 0),
        reach: a.reach + (x.metrics!.reach ?? 0),
        views: a.views + (x.metrics!.views ?? 0),
      }),
      { likes: 0, comments: 0, shares: 0, reach: 0, views: 0 }
    );
    // Reach / views exist only for channels connected with the insights permissions
    const hasReach = measured.some((x) => x.metrics!.reach !== undefined || x.metrics!.views !== undefined);
    const all = total.likes + total.comments + total.shares;

    const avgBy = (key: (d: Date) => number, buckets: number) => {
      const sum = Array(buckets).fill(0);
      const count = Array(buckets).fill(0);
      measured.forEach((x) => {
        const k = key(x.at!);
        sum[k] += interactions(x.metrics);
        count[k]++;
      });
      return sum.map((s, i) => ({ value: count[i] ? s / count[i] : 0, count: count[i] }));
    };
    const weekday = avgBy((d) => d.getDay(), 7);
    const parts = avgBy((d) => DAY_PARTS.findIndex((p) => d.getHours() >= p.from && d.getHours() < p.to), DAY_PARTS.length);

    const byChannel = INSIGHT_PLATFORMS.map((platform) => {
      const pps = published.flatMap((x) => x.post.platformPosts.filter((pp) => pp.platform === platform && pp.metrics));
      return {
        platform,
        posts: pps.length,
        likes: pps.reduce((a, pp) => a + pp.metrics!.likes, 0),
        comments: pps.reduce((a, pp) => a + pp.metrics!.comments, 0),
        shares: pps.reduce((a, pp) => a + (pp.metrics!.shares ?? 0), 0),
        views: pps.some((pp) => pp.metrics!.views !== undefined) ? pps.reduce((a, pp) => a + (pp.metrics!.views ?? 0), 0) : undefined,
      };
    }).filter((c) => c.posts > 0);

    const top = [...measured].sort((a, b) => interactions(b.metrics) - interactions(a.metrics)).slice(0, 5);
    const lastUpdate = (posts ?? [])
      .flatMap((p) => p.platformPosts.map((pp) => pp.metricsUpdatedAt))
      .filter(Boolean)
      .sort()
      .pop();

    return { published: published.length, measured: measured.length, total, hasReach, all, weekday, parts, byChannel, top, lastUpdate };
  }, [posts, range]);

  const onRefresh = async () => {
    try {
      const res = await refresh.mutateAsync();
      toast.success(res.updated ? t('{{count}} posts updated', { count: res.updated }) : t('Statistics are up to date'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Could not refresh the statistics'));
    }
  };

  // What the AI Assistant answers from: the numbers shown on this page
  const aiContext = useMemo(() => {
    const n = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
    const lines = [
      `Insights for the last ${range} days.`,
      `Posts published: ${stats.published} (with statistics: ${stats.measured}).`,
      `Totals: ${stats.total.likes} likes, ${stats.total.comments} comments, ${stats.total.shares} shares` +
        (stats.hasReach ? `, reach ${stats.total.reach}, views ${stats.total.views}.` : '.'),
      'By channel: ' +
        (stats.byChannel.length
          ? stats.byChannel
              .map((c) => `${PLATFORM_CONFIG[c.platform].label} ${c.posts} posts, ${c.likes} likes, ${c.comments} comments, ${c.shares} shares${c.views !== undefined ? `, ${c.views} views` : ''}`)
              .join('; ')
          : 'none') + '.',
      'Top posts:',
      ...stats.top.map(
        (x, i) =>
          `${i + 1}. "${(x.post.caption || 'Untitled').replace(/\s+/g, ' ').slice(0, 120)}" on ${x.post.platformPosts.map((pp) => PLATFORM_CONFIG[pp.platform].label).join(', ')}, ${format(x.at!, 'EEE d MMM HH:mm')}: ${x.metrics!.likes} likes, ${x.metrics!.comments} comments, ${x.metrics!.shares ?? 0} shares${x.metrics!.views !== undefined ? `, ${x.metrics!.views} views` : ''}`
      ),
      'Average interactions per post by publishing day: ' +
        [1, 2, 3, 4, 5, 6, 0].map((i) => `${WEEKDAYS[i]} ${n(stats.weekday[i].value)} (${stats.weekday[i].count} posts)`).join(', ') + '.',
      'By time of day: ' + DAY_PARTS.map((p, i) => `${p.label} ${n(stats.parts[i].value)} (${stats.parts[i].count} posts)`).join(', ') + '.',
      'Followers: ' +
        (growth.length
          ? growth.map((g) => `${channelLabel(g.account)} ${g.current} (${g.change >= 0 ? '+' : ''}${g.change} since ${g.since})`).join('; ')
          : 'not counted yet') + '.',
    ];
    return lines.join('\n');
  }, [stats, range, growth]);

  // Monday first
  const weekdayRows = [1, 2, 3, 4, 5, 6, 0].map((i) => ({ label: t(WEEKDAYS[i]), ...stats.weekday[i] }));
  const partRows = DAY_PARTS.map((p, i) => ({ label: t(p.label), ...stats.parts[i] }));

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2.5 text-xl font-semibold sm:text-2xl lg:text-3xl">
              <BarChart3 className="h-5 w-5 sm:h-6 sm:w-6" /> {t('Insights')}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {stats.lastUpdate
                ? t('Updated {{date}} · refreshed automatically every 6 hours', { date: format(new Date(stats.lastUpdate), 'd MMM, HH:mm') })
                : t('Likes, comments and shares of the posts you publish with PostFlow Pro.')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-full border border-border bg-card p-0.5">
              {RANGES.map((r) => (
                <button
                  key={r}
                  onClick={() => setRange(r)}
                  className={cn(
                    'rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                    range === r ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {t('{{count}} days', { count: r })}
                </button>
              ))}
            </div>
            <Button size="sm" variant="outline" onClick={onRefresh} disabled={refresh.isPending}>
              {refresh.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} {t('Refresh')}
            </Button>
          </div>
        </div>

        <AiAskBar
          context={aiContext}
          contextLabel={t('Answers use the statistics of the last {{count}} days shown on Insights.', { count: range })}
          placeholder={t('Ask the AI Assistant about your statistics…')}
          questions={[
            { label: t('Summarize my results'), question: t('Summarize my results for this period in a few points.') },
            { label: t('What works best?'), question: t('Which of my posts and channels work best, and why?') },
            { label: t('When to post?'), question: t('Based on my statistics, when should I publish my next posts?') },
          ]}
        />

        {connectedInsight.length === 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-pastel-sun/60 px-5 py-4 text-sm">
            <p>{t('Connect Facebook or Instagram to see the likes, comments and shares of your posts.')}</p>
            {can.manageChannels && (
              <Button size="sm" onClick={() => navigate('/accounts')}>
                {t('Connect a channel')}
              </Button>
            )}
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-32 rounded-2xl" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
              <Kpi label={t('Posts published')} value={stats.published} icon={Send} tone="bg-pastel-sky text-sky-900 dark:text-sky-200" />
              <Kpi
                label={t('Reach (accounts reached)')}
                value={stats.hasReach ? stats.total.reach.toLocaleString() : '–'}
                icon={Users}
                tone="bg-pastel-sun text-amber-900 dark:text-amber-200"
              />
              <Kpi label={t('Views')} value={stats.hasReach ? stats.total.views.toLocaleString() : '–'} icon={Eye} tone="bg-pastel-sky text-sky-900 dark:text-sky-200" />
              <Kpi label={t('Likes and reactions')} value={stats.total.likes} icon={Heart} tone="bg-pastel-peach text-orange-900 dark:text-orange-200" />
              <Kpi label={t('Comments')} value={stats.total.comments} icon={MessageCircle} tone="bg-pastel-mint text-emerald-900 dark:text-emerald-200" />
              <Kpi
                label={t('Interactions per post')}
                value={stats.measured ? (stats.all / stats.measured).toFixed(1) : '–'}
                icon={Repeat2}
                tone="bg-pastel-lilac text-violet-900 dark:text-violet-200"
              />
            </div>

            {followerAccounts.length > 0 && <FollowerGrowth growth={growth} loading={followersLoading} range={range} />}

            {stats.measured === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-14 text-center">
                <BarChart3 className="h-7 w-7 text-muted-foreground" />
                <p className="font-semibold">{t('No statistics yet for this period')}</p>
                <p className="max-w-md text-sm text-muted-foreground">
                  {t('Publish on Facebook or Instagram with PostFlow Pro: likes, comments and shares appear here a few hours later, or right away with Refresh.')}
                </p>
              </div>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-soft sm:p-5 lg:col-span-2">
                  <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
                    <Trophy className="h-4 w-4 text-muted-foreground" /> {t('Top posts')}
                  </h2>
                  <div className="divide-y divide-border/70">
                    {stats.top.map(({ post, at, metrics }) => (
                      <button
                        key={post.id}
                        onClick={() => navigate(`/post/${post.id}`)}
                        className="flex w-full items-center gap-4 py-3 text-left first:pt-0 last:pb-0 hover:opacity-80"
                      >
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-muted">
                          {post.media && <MediaThumb media={post.media} className="h-full w-full" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-1 text-sm font-medium">{post.caption || t('Untitled post')}</p>
                          <div className="mt-1 flex items-center gap-2">
                            {post.platformPosts
                              .filter((pp) => pp.metrics)
                              .map((pp) => {
                                const Icon = PlatformIcons[pp.platform];
                                return (
                                  <span key={pp.id ?? pp.platform} className={cn('flex h-5 w-5 items-center justify-center rounded-full', PLATFORM_TILE[pp.platform])}>
                                    <Icon className="h-2.5 w-2.5" />
                                  </span>
                                );
                              })}
                            <span className="text-xs text-muted-foreground">{at && format(at, 'd MMM, HH:mm')}</span>
                          </div>
                        </div>
                        {metrics && <MetricsLine metrics={metrics} />}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-soft sm:p-5">
                  <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
                    <Clock className="h-4 w-4 text-muted-foreground" /> {t('Best days')}
                  </h2>
                  <p className="mb-4 text-xs text-muted-foreground">{t('Average interactions per post, by publishing day.')}</p>
                  <Bars rows={weekdayRows} />
                </section>

                <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-soft sm:p-5">
                  <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
                    <Clock className="h-4 w-4 text-muted-foreground" /> {t('Best times')}
                  </h2>
                  <p className="mb-4 text-xs text-muted-foreground">{t('Average interactions per post, by publishing time.')}</p>
                  <Bars rows={partRows} />
                </section>

                <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-soft sm:p-5 lg:col-span-2">
                  <h2 className="mb-4 text-sm font-semibold">{t('By channel')}</h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {stats.byChannel.map((c) => {
                      const Icon = PlatformIcons[c.platform];
                      return (
                        <div key={c.platform} className="flex items-center gap-3 rounded-xl bg-muted/50 p-3">
                          <span className={cn('flex h-9 w-9 items-center justify-center rounded-full', PLATFORM_TILE[c.platform])}>
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold">{PLATFORM_CONFIG[c.platform].label}</p>
                            <p className="text-xs text-muted-foreground">{t('{{count}} posts', { count: c.posts })}</p>
                          </div>
                          <MetricsLine metrics={{ likes: c.likes, comments: c.comments, shares: c.platform === 'instagram' ? undefined : c.shares, views: c.views }} />
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {stats.hasReach || stats.measured === 0
                ? t('Reach counts the accounts that saw your posts on Facebook and Instagram; views count every display or play.')
                : t('To see reach and views, reconnect your Facebook Pages and Instagram accounts and accept the statistics permissions.')}
            </p>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
