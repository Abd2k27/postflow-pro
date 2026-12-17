import { useTranslation } from 'react-i18next';
import { useMemo, useState } from 'react';
import { addDays, differenceInCalendarWeeks, isSameDay, startOfDay } from 'date-fns';
import { format } from '@/lib/dates';
import { useNavigate } from 'react-router-dom';
import { useComposer } from '@/components/composer/ComposerContext';
import { DEFAULT_SCHEDULE, slotsForDay, usePostingSchedule } from '@/hooks/usePostingSchedule';
import { usePreferences } from '@/hooks/useWorkspace';
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Flame,
  Image as ImageIcon,
  Link2,
  PenLine,
  Plus,
  Send,
  Target,
} from 'lucide-react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/StatusBadge';
import { MediaThumb } from '@/components/MediaThumb';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { usePosts } from '@/hooks/usePosts';
import { useAccounts } from '@/hooks/useAccounts';
import { useProfile } from '@/hooks/useProfile';
import { useMediaAssets } from '@/hooks/useMediaAssets';
import { postDate, postTab } from '@/lib/postDate';
import { cn } from '@/lib/utils';
import { AiAskBar } from '@/components/AiAskBar';
import { WeeklyGoalsPanel, useGoals, weeklyProgress } from '@/components/WeeklyGoals';


function Panel({ title, icon: Icon, action, children, className }: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('rounded-2xl border border-border/80 bg-card p-4 shadow-soft sm:p-5', className)}>
      <header className="mb-3 flex items-center justify-between gap-2 sm:mb-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="h-4 w-4 text-muted-foreground" /> {title}
        </h2>
        {action}
      </header>
      {children}
    </section>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { openComposer } = useComposer();
  const { data: schedule } = usePostingSchedule();
  const { timeFmt, prefs } = usePreferences();
  const goals = useGoals();
  const { t } = useTranslation();
  const go = (to: string) => (to === '/compose' ? openComposer() : navigate(to));
  const { data: posts, isLoading: postsLoading } = usePosts();
  const { data: accounts } = useAccounts();
  const { data: profile } = useProfile();
  const { data: media } = useMediaAssets();

  const connected = accounts?.filter((a) => a.connected) ?? [];
  const firstName = profile?.displayName?.split(' ')[0];
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? t('Good morning') : hour < 18 ? t('Good afternoon') : t('Good evening');

  /* ---------- Getting started ---------- */
  const steps = [
    {
      id: 'connect',
      label: t('Connect a channel'),
      done: connected.length > 0,
      icon: Link2,
      text: t('Pick where you post — your Facebook Page, Instagram or TikTok. PostFlow Pro publishes there for you.'),
      cta: t('Connect a channel'),
      to: '/accounts',
    },
    {
      id: 'post',
      label: t('Create your first post'),
      done: (posts?.length ?? 0) > 0,
      icon: PenLine,
      text: t('Write a caption, add a photo or video and send it out in one click.'),
      cta: t('Create a post'),
      to: '/compose',
    },
    {
      id: 'multi',
      label: t('Post to two channels at once'),
      done: (posts ?? []).some((p) => p.platformPosts.length >= 2),
      icon: Send,
      text: t('Select several channels in the editor to share the same post everywhere.'),
      cta: t('Create a post'),
      to: '/compose',
    },
    {
      id: 'schedule',
      label: t('Schedule a post'),
      done: (posts ?? []).some((p) => !!p.scheduledAt),
      icon: CalendarClock,
      text: t('Add a post to your queue: it goes out at your next free posting slot.'),
      cta: t('Schedule a post'),
      to: '/compose',
    },
    {
      id: 'media',
      label: t('Upload to your media library'),
      done: (media?.length ?? 0) > 0,
      icon: ImageIcon,
      text: t('Keep your photos and videos in one place so they are ready for your next post.'),
      cta: t('Open media library'),
      to: '/media',
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const firstOpen = steps.find((s) => !s.done)?.id ?? steps[0].id;
  const [selected, setSelected] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const active = steps.find((s) => s.id === (selected ?? firstOpen))!;

  /* ---------- Scorecard ---------- */
  const score = useMemo(() => {
    const list = posts ?? [];
    const sent = list.filter((p) => postTab(p) === 'sent');
    const thisWeek = weeklyProgress(list, prefs.weekStartsOn, now).posts;
    const target = goals.posts ?? 0;

    const weeks = new Set(sent.map((p) => differenceInCalendarWeeks(now, postDate(p), { weekStartsOn: 1 })));
    let streak = 0;
    let w = weeks.has(0) ? 0 : 1; // the current week can still be completed
    while (weeks.has(w)) {
      streak++;
      w++;
    }

    const attempts = list.flatMap((p) => p.platformPosts).filter((pp) => pp.status === 'published' || pp.status === 'failed');
    const successRate = attempts.length ? Math.round((attempts.filter((a) => a.status === 'published').length / attempts.length) * 100) : null;
    return { streak, thisWeek, target, goalPct: target ? Math.min(100, Math.round((thisWeek / target) * 100)) : null, successRate };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posts, goals.posts, prefs.weekStartsOn]);

  /* ---------- Up next ---------- */
  const upNext = [0, 1, 2].map((i) => {
    const day = addDays(startOfDay(now), i + 1);
    return {
      day,
      posts: (posts ?? []).filter((p) => postTab(p) === 'queue' && isSameDay(postDate(p), day)),
    };
  });
  const recent = (posts ?? []).filter((p) => postTab(p) === 'sent').slice(0, 4);

  const cards = [
    { label: t('Week streak'), value: `${score.streak}`, hint: score.streak === 1 ? t('week in a row') : t('weeks in a row'), icon: Flame, bg: 'bg-pastel-mint' },
    {
      label: t('Posting goal'),
      value: score.goalPct === null ? '—' : `${score.goalPct}%`,
      hint: score.target ? t('{{done}}/{{goal}} posts this week', { done: score.thisWeek, goal: score.target }) : t('{{done}} posts this week', { done: score.thisWeek }),
      icon: Target,
      bg: 'bg-pastel-sun',
    },
    { label: t('Success rate'), value: score.successRate === null ? '—' : `${score.successRate}%`, hint: t('of posts published without errors'), icon: CheckCircle2, bg: 'bg-pastel-lilac' },
  ];

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl space-y-4 sm:space-y-6">
        {/* Header */}
        <div className="space-y-4">
          <div>
            <h1 className="text-xl font-semibold sm:text-2xl lg:text-3xl">
              👋 {greeting}{firstName ? `, ${firstName}` : ''}!
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">{format(now, t('EEE, MMM d yyyy')).replace(/^./, (c) => c.toUpperCase())}</p>
          </div>
          <AiAskBar />
        </div>

        {/* Getting started */}
        {doneCount < steps.length && (
          <section className="rounded-2xl border border-border/80 bg-card shadow-soft">
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left sm:px-5 sm:py-4"
            >
              <span className="text-sm font-semibold">{t('Get started with PostFlow Pro')}</span>
              <span className="flex items-center gap-3 text-xs text-muted-foreground">
                {t('{{done}}/{{total}} completed', { done: doneCount, total: steps.length })}
                <ChevronDown className={cn('h-4 w-4 transition-transform', collapsed && '-rotate-90')} />
              </span>
            </button>
            {!collapsed && (
              <div className="grid gap-4 border-t border-border/80 p-4 sm:p-5 lg:grid-cols-[minmax(0,240px)_1fr]">
                <ol className="space-y-1">
                  {steps.map((s) => (
                    <li key={s.id}>
                      <button
                        onClick={() => setSelected(s.id)}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors',
                          active.id === s.id ? 'bg-muted font-semibold' : 'hover:bg-muted/60',
                          s.done && 'text-muted-foreground line-through'
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                            s.done ? 'border-success bg-success text-white' : 'border-muted-foreground/40'
                          )}
                        >
                          {s.done && <Check className="h-3 w-3" />}
                        </span>
                        {s.label}
                      </button>
                    </li>
                  ))}
                </ol>
                <div className="flex flex-col justify-between gap-4 rounded-2xl bg-pastel-sky/50 p-4 sm:gap-6 sm:p-6 xl:flex-row xl:items-center">
                  <div className="max-w-md">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-card shadow-soft">
                      <active.icon className="h-5 w-5" />
                    </span>
                    <h3 className="mt-4 text-lg font-semibold">{active.label}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{active.text}</p>
                  </div>
                  {active.done ? (
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-success">
                      <CheckCircle2 className="h-4 w-4" /> {t('Done')}
                    </span>
                  ) : (
                    <Button onClick={() => go(active.to)} className="shrink-0">
                      {active.cta} <ArrowRight className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Scorecard */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {cards.map((c) => (
            <div key={c.label} className={cn('flex flex-col items-start gap-2 rounded-2xl p-3 lg:flex-row lg:items-center lg:gap-4 lg:p-5', c.bg)} title={c.hint}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-card/80 lg:h-11 lg:w-11">
                <c.icon className="h-4 w-4 lg:h-5 lg:w-5" />
              </span>
              <div className="min-w-0">
                {postsLoading ? <Skeleton className="h-7 w-12" /> : <p className="text-xl font-semibold tracking-tight lg:text-2xl">{c.value}</p>}
                <p className="text-xs font-medium leading-tight lg:text-sm">{c.label}</p>
                <p className="hidden text-xs text-foreground/60 lg:block">{c.hint}</p>
              </div>
            </div>
          ))}
        </div>

        <WeeklyGoalsPanel posts={posts ?? []} />

        <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
          {/* Up next */}
          <Panel
            title={t('Up next')}
            icon={CalendarClock}
            action={
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate('/history?view=calendar')}>
                {t('Calendar')} <ArrowRight className="h-3 w-3" />
              </Button>
            }
          >
            <div className="space-y-4">
              {upNext.map(({ day, posts: dayPosts }) => (
                <div key={day.toISOString()}>
                  <p className="mb-2 text-xs font-semibold text-muted-foreground">{format(day, t('EEEE, d MMM')).replace(/^./, (c) => c.toUpperCase())}</p>
                  {dayPosts.length ? (
                    <div className="space-y-2">
                      {dayPosts.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => navigate(`/post/${p.id}`)}
                          className="flex w-full items-center gap-3 rounded-xl border border-border/80 p-2.5 text-left transition hover:bg-muted/50"
                        >
                          <span className="shrink-0 text-xs font-semibold">{format(postDate(p), timeFmt)}</span>
                          <span className="min-w-0 truncate text-sm">{p.caption || t('Untitled post')}</span>
                          <span className="ml-auto flex -space-x-1">
                            {p.platformPosts.map((pp) => {
                              const Icon = PlatformIcons[pp.platform];
                              return (
                                <span key={pp.id ?? pp.platform} className={cn('flex h-5 w-5 items-center justify-center rounded-full ring-2 ring-card', PLATFORM_TILE[pp.platform])}>
                                  <Icon className="h-2.5 w-2.5" />
                                </span>
                              );
                            })}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <button
                      onClick={() =>
                        openComposer({
                          scheduledAt: slotsForDay(day, schedule ?? DEFAULT_SCHEDULE).find((t) => t.getTime() > Date.now() + 5 * 60_000),
                        })
                      }
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border py-2.5 text-xs font-medium text-muted-foreground transition hover:border-foreground/40 hover:text-foreground"
                    >
                      <Plus className="h-3.5 w-3.5" /> {t('Create post')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Panel>

          {/* Recently sent */}
          <Panel
            title={t('Recently sent')}
            icon={Send}
            action={
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => navigate('/history?tab=sent')}>
                {t('View all')} <ArrowRight className="h-3 w-3" />
              </Button>
            }
          >
            {postsLoading ? (
              <div className="space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}</div>
            ) : recent.length ? (
              <div className="space-y-2">
                {recent.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => navigate(`/post/${p.id}`)}
                    className="flex w-full items-center gap-3 rounded-xl border border-border/80 p-2.5 text-left transition hover:bg-muted/50"
                  >
                    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-muted">
                      {p.media && <MediaThumb media={p.media} className="h-full w-full" showPlay={false} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{p.caption || t('Untitled post')}</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {p.platformPosts.map((pp) => {
                          const Icon = PlatformIcons[pp.platform];
                          return (
                            <span key={pp.id ?? pp.platform} className="flex items-center gap-1">
                              <Icon className="h-3 w-3 text-muted-foreground" />
                              <StatusBadge status={pp.status} />
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">{format(postDate(p), 'd MMM')}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border py-10 text-center">
                <p className="text-sm text-muted-foreground">{t('Nothing sent yet.')}</p>
                <Button size="sm" onClick={() => openComposer()}>{t('Create your first post')}</Button>
              </div>
            )}
          </Panel>
        </div>
      </div>
    </DashboardLayout>
  );
}
