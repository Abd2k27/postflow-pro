import { useTranslation } from 'react-i18next';
import { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, addMonths, eachDayOfInterval, endOfMonth, endOfWeek, isSameDay, isSameMonth, isToday, setHours, startOfDay, startOfHour, startOfMonth, startOfWeek, subDays, subMonths } from 'date-fns';
import { format } from '@/lib/dates';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { MediaThumb } from '@/components/MediaThumb';
import { postDate } from '@/lib/postDate';
import { cn } from '@/lib/utils';
import { useComposer } from '@/components/composer/ComposerContext';
import { DEFAULT_SCHEDULE, slotsForDay, usePostingSchedule } from '@/hooks/usePostingSchedule';
import { usePreferences } from '@/hooks/useWorkspace';
import type { Post } from '@/types/post';

type View = 'week' | 'month';

const STATUS_DOT: Record<Post['status'], string> = {
  draft: 'bg-muted-foreground/40',
  pending_approval: 'bg-pastel-sun',
  scheduled: 'bg-primary',
  publishing: 'bg-warning',
  published: 'bg-success',
  partial: 'bg-warning',
  failed: 'bg-destructive',
};

function PostPill({ post, compact }: { post: Post; compact?: boolean }) {
  const navigate = useNavigate();
  const { openComposer } = useComposer();
  const date = postDate(post);
  const editable = post.status === 'draft' || post.status === 'scheduled';
  const { timeFmt } = usePreferences();
  const { t } = useTranslation();
  return (
    <button
      onClick={() => (editable ? openComposer({ post }) : navigate(`/post/${post.id}`))}
      className="w-full rounded-xl border border-border/80 bg-card p-1.5 text-left shadow-soft transition hover:-translate-y-px hover:shadow-lift"
    >
      <div className="flex items-center gap-1">
        <div className="flex -space-x-1">
          {post.platformPosts.map((pp) => {
            const Icon = PlatformIcons[pp.platform];
            return (
              <span
                key={pp.id ?? pp.platform}
                className={cn('flex h-4 w-4 items-center justify-center rounded-full ring-2 ring-card', PLATFORM_TILE[pp.platform])}
              >
                <Icon className="h-2 w-2" />
              </span>
            );
          })}
        </div>
        <span className="text-[10px] font-semibold text-muted-foreground">{format(date, timeFmt)}</span>
        <span className={cn('ml-auto h-1.5 w-1.5 rounded-full', STATUS_DOT[post.status])} />
      </div>
      {!compact && (
        <div className="mt-1 flex items-center gap-1.5">
          {post.media && (
            <MediaThumb media={post.media} className="h-7 w-7 shrink-0 rounded-md" showPlay={false} />
          )}
          <p className="line-clamp-2 text-[11px] leading-snug">{post.caption || t('Untitled post')}</p>
        </div>
      )}
    </button>
  );
}

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const ROW = 'h-[72px]';

/** Buffer-style week: one row per hour, posting slots shown as dashed placeholders. */
function WeekGrid({ days, posts }: { days: Date[]; posts: Post[] }) {
  const { openComposer } = useComposer();
  const { data: schedule } = usePostingSchedule();
  const scroller = useRef<HTMLDivElement>(null);
  const { timeFmt } = usePreferences();
  const { t } = useTranslation();

  useEffect(() => {
    // Start the view around the first posting slot, like a work day.
    const first = Number((schedule ?? DEFAULT_SCHEDULE).times[0]?.split(':')[0] ?? 8);
    scroller.current?.scrollTo({ top: Math.max(first - 1, 0) * 72 });
  }, [schedule]);

  const now = Date.now();

  return (
    <div className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-soft">
      <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-border/80">
        <div />
        {days.map((d) => (
          <div key={d.toISOString()} className="py-2.5 text-center text-xs font-semibold text-muted-foreground">
            <span className={cn(isToday(d) && 'text-primary')}>
              {format(d, 'EEE')}{' '}
              <span className={cn('ml-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full', isToday(d) && 'bg-primary text-primary-foreground')}>
                {format(d, 'd')}
              </span>
            </span>
          </div>
        ))}
      </div>
      <div ref={scroller} className="max-h-[620px] overflow-y-auto">
        <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))]">
          {HOURS.map((h) => (
            <div key={h} className="contents">
              <div className={cn(ROW, 'border-b border-border/60 pr-2 pt-1 text-right text-[11px] font-medium text-muted-foreground')}>
                {format(setHours(startOfDay(new Date()), h), timeFmt === 'HH:mm' ? 'HH:mm' : 'h a')}
              </div>
              {days.map((day) => {
                const cellStart = setHours(startOfDay(day), h);
                const cellPosts = posts.filter((p) => startOfHour(postDate(p)).getTime() === cellStart.getTime());
                const slots = slotsForDay(day, schedule ?? DEFAULT_SCHEDULE).filter(
                  (t) =>
                    t.getHours() === h &&
                    t.getTime() > now &&
                    !cellPosts.some((p) => postDate(p).getTime() === t.getTime())
                );
                const future = cellStart.getTime() + 3600_000 > now;
                return (
                  <div
                    key={day.toISOString()}
                    className={cn(
                      ROW,
                      'group relative space-y-1 overflow-y-auto border-b border-l border-border/60 p-1',
                      isToday(day) && 'bg-pastel-sky/20',
                      !future && 'bg-muted/30'
                    )}
                  >
                    {cellPosts.map((p) => (
                      <PostPill key={p.id} post={p} compact />
                    ))}
                    {slots.map((t) => (
                      <button
                        key={t.toISOString()}
                        onClick={() => openComposer({ scheduledAt: t })}
                        className="flex w-full items-center gap-1 rounded-lg border border-dashed border-border px-1.5 py-1 text-[10px] font-semibold text-muted-foreground transition hover:border-primary hover:text-primary"
                      >
                        <Plus className="h-3 w-3" /> {format(t, timeFmt)}
                      </button>
                    ))}
                    {future && cellPosts.length === 0 && slots.length === 0 && (
                      <button
                        onClick={() =>
                          openComposer({ scheduledAt: new Date(Math.max(cellStart.getTime(), now + 15 * 60_000)) })
                        }
                        className="absolute inset-1 flex items-center justify-center rounded-lg text-[10px] font-semibold text-muted-foreground opacity-0 transition hover:bg-muted group-hover:opacity-100"
                        aria-label={`${t('New post')} ${format(cellStart, 'EEE HH:mm')}`}
                      >
                        <Plus className="h-3 w-3" /> {t('New')}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CalendarView({ posts }: { posts: Post[] }) {
  const { openComposer } = useComposer();
  const { data: schedule } = usePostingSchedule();
  const { prefs } = usePreferences();
  const weekStartsOn = prefs.weekStartsOn;
  const { t } = useTranslation();
  const [view, setView] = useState<View>('week');
  const [cursor, setCursor] = useState(new Date());

  const days = useMemo(() => {
    if (view === 'week') {
      return eachDayOfInterval({ start: startOfWeek(cursor, { weekStartsOn }), end: endOfWeek(cursor, { weekStartsOn }) });
    }
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn });
    const end = endOfWeek(endOfMonth(cursor), { weekStartsOn });
    return eachDayOfInterval({ start, end });
  }, [cursor, view, weekStartsOn]);

  const postsFor = (day: Date) =>
    posts
      .filter((p) => isSameDay(postDate(p), day))
      .sort((a, b) => postDate(a).getTime() - postDate(b).getTime());

  const prev = () => setCursor(view === 'week' ? subDays(cursor, 7) : subMonths(cursor, 1));
  const next = () => setCursor(view === 'week' ? addDays(cursor, 7) : addMonths(cursor, 1));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={prev} aria-label={t('Previous')}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={next} aria-label={t('Next')}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <h2 className="text-lg font-semibold">{format(cursor, 'MMMM yyyy').replace(/^./, (c) => c.toUpperCase())}</h2>
        <Button variant="outline" size="sm" className="h-8" onClick={() => setCursor(new Date())}>
          {t('Today')}
        </Button>
        <div className="ml-auto flex rounded-full border border-border bg-card p-0.5">
          {(['week', 'month'] as View[]).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-semibold capitalize transition-colors',
                view === v ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {t(v === 'week' ? 'Week' : 'Month')}
            </button>
          ))}
        </div>
      </div>

      {view === 'week' ? (
        <WeekGrid days={days} posts={posts} />
      ) : (
      <div className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-soft">
        <div className="grid grid-cols-7 border-b border-border/80">
          {days.slice(0, 7).map((d) => (
            <div key={d.toISOString()} className="py-2.5 text-center text-xs font-semibold text-muted-foreground">
              {format(d, 'EEE')}
            </div>
          ))}
        </div>

        <div
          className="grid auto-rows-[minmax(112px,_1fr)] grid-cols-7"
        >
          {days.map((day) => {
            const dayPosts = postsFor(day);
            const outside = view === 'month' && !isSameMonth(day, cursor);
            return (
              <div
                key={day.toISOString()}
                className={cn(
                  'group relative space-y-1.5 border-b border-r border-border/60 p-1.5 [&:nth-child(7n)]:border-r-0',
                  outside && 'bg-muted/40',
                  isToday(day) && 'bg-pastel-sky/30'
                )}
              >
                {view === 'month' && (
                  <span
                    className={cn(
                      'flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold',
                      isToday(day) ? 'bg-primary text-primary-foreground' : outside ? 'text-muted-foreground/50' : 'text-muted-foreground'
                    )}
                  >
                    {format(day, 'd')}
                  </span>
                )}
                {dayPosts.map((p) => (
                  <PostPill key={p.id} post={p} compact={view === 'month'} />
                ))}
                {!(startOfDay(day) < startOfDay(new Date())) && (
                <button
                  onClick={() =>
                    openComposer({
                      scheduledAt: slotsForDay(day, schedule ?? DEFAULT_SCHEDULE).find((slot) => slot.getTime() > Date.now() + 5 * 60_000),
                    })
                  }
                  className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-transparent py-1 text-[11px] font-medium text-muted-foreground opacity-0 transition group-hover:border-border group-hover:opacity-100"
                >
                  <Plus className="h-3 w-3" /> {t('New')}
                </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      )}
    </div>
  );
}
