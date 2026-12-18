import { useTranslation } from 'react-i18next';
import { Line, LineChart, ResponsiveContainer, Tooltip, YAxis } from 'recharts';
import { TrendingDown, TrendingUp, UserPlus } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { channelLabel } from '@/lib/channels';
import { format } from '@/lib/dates';
import { cn } from '@/lib/utils';
import type { ChannelGrowth } from '@/hooks/useFollowers';

const dayLabel = (day: string) => format(new Date(`${day}T12:00:00`), 'd MMM');

export function FollowerGrowth({ growth, loading, range }: { growth: ChannelGrowth[]; loading: boolean; range: number }) {
  const { t } = useTranslation();
  const rangeStart = new Date(Date.now() - range * 86400_000).toISOString().slice(0, 10);

  return (
    <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-soft sm:p-5">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <UserPlus className="h-4 w-4 text-muted-foreground" /> {t('Followers')}
      </h2>
      <p className="mb-4 text-xs text-muted-foreground">
        {t('Counted every day on Facebook, Instagram and YouTube. The curve grows a little more each day.')}
      </p>
      {loading ? (
        <Skeleton className="h-24 w-full rounded-xl" />
      ) : !growth.length ? (
        <p className="py-4 text-center text-sm text-muted-foreground">{t('The first count is being taken: come back in a moment.')}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {growth.map((g) => {
            const Icon = PlatformIcons[g.account.platform];
            const up = g.change >= 0;
            return (
              <div key={g.account.id} className="rounded-xl bg-muted/50 p-3">
                <div className="flex items-center gap-2.5">
                  <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', PLATFORM_TILE[g.account.platform])}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs text-muted-foreground">{channelLabel(g.account)}</p>
                    <p className="text-lg font-semibold leading-tight">{g.current.toLocaleString()}</p>
                  </div>
                  {g.points.length > 1 && (
                    <span
                      className={cn(
                        'flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold',
                        g.change === 0 ? 'bg-muted text-muted-foreground' : up ? 'bg-pastel-mint text-emerald-900 dark:text-emerald-200' : 'bg-pastel-peach text-orange-900 dark:text-orange-200'
                      )}
                    >
                      {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                      {g.change > 0 ? '+' : ''}
                      {g.change.toLocaleString()}
                    </span>
                  )}
                </div>
                {g.points.length > 1 ? (
                  <>
                    <div className="mt-2 h-12">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={g.points}>
                          <YAxis hide domain={['dataMin - 1', 'dataMax + 1']} />
                          <Tooltip
                            formatter={(v: number) => [v.toLocaleString(), t('Followers')]}
                            labelFormatter={(_, p) => (p?.[0]?.payload?.day ? dayLabel(p[0].payload.day) : '')}
                            contentStyle={{ borderRadius: 12, fontSize: 12 }}
                          />
                          <Line type="monotone" dataKey="followers" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {g.since > rangeStart
                        ? t('Since {{date}} (first count)', { date: dayLabel(g.since) })
                        : t('Over the last {{count}} days', { count: range })}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-[11px] text-muted-foreground">{t('First count today: the change appears from tomorrow.')}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
