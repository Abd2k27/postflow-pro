import { useTranslation } from 'react-i18next';
import { useMemo, useState } from 'react';
import { addDays, isSameMinute, isToday, isTomorrow, isYesterday, startOfDay } from 'date-fns';
import { format } from '@/lib/dates';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CalendarDays, Clock, Eye, List, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/StatusBadge';
import { MediaThumb } from '@/components/MediaThumb';
import { CalendarView } from '@/components/CalendarView';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { usePosts, useDeletePost } from '@/hooks/usePosts';
import { supabase } from '@/lib/supabase';
import { postDate, postTab, type PublishTab } from '@/lib/postDate';
import { cn } from '@/lib/utils';
import i18n from '@/i18n';
import { useComposer } from '@/components/composer/ComposerContext';
import { PostingScheduleEditor } from '@/components/composer/PostingScheduleEditor';
import { DEFAULT_SCHEDULE, slotsForDay, usePostingSchedule } from '@/hooks/usePostingSchedule';
import { TagList, TagPicker } from '@/components/TagPicker';
import { usePreferences } from '@/hooks/useWorkspace';
import { PLATFORM_CONFIG, type Platform, type Post } from '@/types/post';
import { useCurrentWorkspace } from '@/contexts/WorkspaceContext';
import { useAuth } from '@/contexts/AuthContext';
import { useMemberNames } from '@/hooks/useTeam';
import { MetricsLine } from '@/components/MetricsLine';
import { useAccounts, useChannelLabel } from '@/hooks/useAccounts';
import { handle } from '@/lib/channels';

const TABS: { id: PublishTab; label: string; empty: string }[] = [
  { id: 'queue', label: 'Queue', empty: 'Nothing scheduled yet. Plan a post and it will wait here until it goes out.' },
  { id: 'approvals', label: 'Approvals', empty: 'Nothing to approve. Posts submitted by contributors wait here until someone approves them.' },
  { id: 'drafts', label: 'Drafts', empty: 'No drafts. Drafts you save from the editor will show up here.' },
  { id: 'sent', label: 'Sent', empty: 'Nothing sent yet. Published posts and their status appear here.' },
];

function dayLabel(d: Date) {
  const day = format(d, 'd MMMM');
  if (isToday(d)) return i18n.t('Today, {{day}}', { day });
  if (isTomorrow(d)) return i18n.t('Tomorrow, {{day}}', { day });
  if (isYesterday(d)) return i18n.t('Yesterday, {{day}}', { day });
  return format(d, i18n.t('EEEE, d MMMM')).replace(/^./, (c) => c.toUpperCase());
}

function PostRow({
  post,
  onDelete,
  onRetry,
  deleting,
}: {
  post: Post;
  onDelete: (id: string) => void;
  onRetry: (id: string) => void;
  deleting: boolean;
}) {
  const navigate = useNavigate();
  const { openComposer } = useComposer();
  const labelFor = useChannelLabel();
  const failed = post.platformPosts.some((pp) => pp.status === 'failed');
  const { can } = useCurrentWorkspace();
  const { user } = useAuth();
  const names = useMemberNames();
  const mine = !post.createdBy || post.createdBy === user?.id;
  const unsent = post.status === 'draft' || post.status === 'pending_approval' || post.status === 'scheduled';
  // Contributors only edit and delete their own drafts / submissions (the database enforces the same rule).
  const editable = unsent && (can.publish || (mine && post.status !== 'scheduled'));
  const deletable = can.publish || (mine && (post.status === 'draft' || post.status === 'pending_approval'));
  const author = post.createdBy && post.createdBy !== user?.id ? names.get(post.createdBy) : null;
  const { timeFmt } = usePreferences();
  const { t } = useTranslation();
  return (
    <div className="group flex items-start gap-3 rounded-2xl border border-border/80 bg-card p-3 shadow-soft transition hover:shadow-lift sm:gap-4 sm:p-4">
      <span className="w-12 shrink-0 pt-0.5 text-xs font-semibold text-muted-foreground sm:w-16 sm:text-sm">
        {post.status === 'draft' ? t('Draft') : post.status === 'pending_approval' ? t('To approve') : format(postDate(post), timeFmt)}
      </span>
      <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-muted sm:h-14 sm:w-14">
        {post.media ? <MediaThumb media={post.media} className="h-full w-full" /> : null}
      </div>
      <button
        className="min-w-0 flex-1 text-left"
        onClick={() => (editable ? openComposer({ post }) : navigate(`/post/${post.id}`))}
      >
        <p className="line-clamp-2 text-sm font-medium">{post.caption || t('Untitled post')}</p>
        {post.hashtags.length > 0 && (
          <p className="mt-1 truncate text-xs text-primary">{post.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ')}</p>
        )}
        {author && <p className="mt-1 text-xs text-muted-foreground">{t('By {{name}}', { name: author })}</p>}
        <TagList ids={post.tagIds} className="mt-2" />
        <div className="mt-2 flex flex-wrap gap-2">
          {post.platformPosts.map((pp) => {
            const Icon = PlatformIcons[pp.platform];
            return (
              <span key={pp.id ?? pp.platform} className="flex flex-wrap items-center gap-1.5" title={labelFor(pp)}>
                <span className={cn('flex h-5 w-5 items-center justify-center rounded-full', PLATFORM_TILE[pp.platform])}>
                  <Icon className="h-2.5 w-2.5" />
                </span>
                <StatusBadge status={pp.status} />
                {pp.metrics && <MetricsLine metrics={pp.metrics} className="ml-1" />}
              </span>
            );
          })}
        </div>
      </button>
      <div className="-my-1 -mr-1 flex shrink-0 flex-col gap-0.5 transition sm:m-0 sm:flex-row sm:gap-1 sm:opacity-60 sm:group-hover:opacity-100">
        {editable ? (
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openComposer({ post })} title={t('Edit')}>
            <Pencil className="h-4 w-4" />
          </Button>
        ) : (
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => navigate(`/post/${post.id}`)} title={t('View')}>
            <Eye className="h-4 w-4" />
          </Button>
        )}
        {failed && can.publish && (
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onRetry(post.id)} title={t('Retry failed channels')}>
            <RotateCcw className="h-4 w-4" />
          </Button>
        )}
        {deletable && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 hover:text-destructive"
            onClick={() => onDelete(post.id)}
            disabled={deleting}
            title={t('Delete')}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

function EmptySlot({ at }: { at: Date }) {
  const { openComposer } = useComposer();
  const { timeFmt } = usePreferences();
  const { t } = useTranslation();
  return (
    <button
      onClick={() => openComposer({ scheduledAt: at })}
      className="group flex w-full items-center gap-3 rounded-2xl border border-dashed border-border px-3 py-3 text-left sm:gap-4 sm:px-4 transition hover:border-foreground/30 hover:bg-card"
    >
      <span className="w-12 shrink-0 text-xs font-semibold text-muted-foreground sm:w-16 sm:text-sm">{format(at, timeFmt)}</span>
      <span className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground group-hover:text-foreground">
        <Plus className="h-4 w-4" /> {t('New')}
      </span>
    </button>
  );
}

const QUEUE_DAYS = 7;

export default function PostHistory() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'calendar' ? 'calendar' : 'list';
  const tab = (params.get('tab') as PublishTab) || 'queue';
  // Filter by account ("platform:x" for older posts without one)
  const [channel, setChannel] = useState<string>('all');
  const { data: allAccounts } = useAccounts();
  const keyOf = (pp: { accountId?: string | null; platform: Platform }) => pp.accountId ?? `platform:${pp.platform}`;
  const [tagFilter, setTagFilter] = useState<string[]>([]);

  const { data: posts, isLoading } = usePosts();
  const { data: schedule } = usePostingSchedule();
  const deletePost = useDeletePost();
  const { openComposer } = useComposer();
  const { t } = useTranslation();
  const { can } = useCurrentWorkspace();

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next, { replace: true });
  };

  const channelsInUse = useMemo(() => {
    // One chip per channel name: the same account connected again (new connection, or TikTok's
    // sandbox and production apps, which give it another id) keeps a single chip.
    const groups = new Map<string, { platform: Platform; username?: string; keys: Set<string>; connected: boolean }>();
    (posts ?? []).forEach((p) =>
      p.platformPosts.forEach((pp) => {
        const account = allAccounts?.find((a) => a.id === pp.accountId);
        const name = account?.username?.trim().toLowerCase().replace(/^@/, '');
        const id = name ? `${pp.platform}:name:${name}` : keyOf(pp);
        const g = groups.get(id) ?? { platform: pp.platform, username: account?.username?.trim(), keys: new Set<string>(), connected: false };
        g.keys.add(keyOf(pp));
        g.connected ||= !!account?.connected;
        groups.set(id, g);
      })
    );
    const perNetwork = (pl: Platform) => [...groups.values()].filter((c) => c.platform === pl).length;
    return [...groups.entries()].map(([key, c]) => ({
      key,
      keys: c.keys,
      platform: c.platform,
      connected: c.connected,
      // Several accounts of one network: tell them apart by name
      label: perNetwork(c.platform) > 1 && c.username ? handle(c.username) : PLATFORM_CONFIG[c.platform].label,
    }));
  }, [posts, allAccounts]);
  const selectedKeys = channelsInUse.find((c) => c.key === channel)?.keys;

  const filtered = useMemo(
    () =>
      (posts ?? []).filter(
        (p) =>
          (channel === 'all' || p.platformPosts.some((pp) => selectedKeys?.has(keyOf(pp)))) &&
          (!tagFilter.length || p.tagIds.some((t) => tagFilter.includes(t)))
      ),
    [posts, channel, tagFilter, selectedKeys]
  );
  const counts = useMemo(() => {
    const c: Record<PublishTab, number> = { queue: 0, approvals: 0, drafts: 0, sent: 0 };
    filtered.forEach((p) => c[postTab(p)]++);
    return c;
  }, [filtered]);

  const grouped = useMemo(() => {
    const list = filtered
      .filter((p) => postTab(p) === tab)
      .sort((a, b) =>
        tab === 'queue' ? postDate(a).getTime() - postDate(b).getTime() : postDate(b).getTime() - postDate(a).getTime()
      );
    const groups: { key: string; date: Date; posts: Post[] }[] = [];
    list.forEach((p) => {
      const d = postDate(p);
      const key = format(d, 'yyyy-MM-dd');
      const last = groups[groups.length - 1];
      if (last?.key === key) last.posts.push(p);
      else groups.push({ key, date: d, posts: [p] });
    });
    return groups;
  }, [filtered, tab]);

  /** Queue tab: the next days, each with its free slots and the posts scheduled that day. */
  const queueDays = useMemo(() => {
    const queued = filtered.filter((p) => postTab(p) === 'queue').sort((a, b) => postDate(a).getTime() - postDate(b).getTime());
    const now = Date.now();
    const today = startOfDay(new Date());
    const days: { key: string; date: Date; items: ({ kind: 'post'; post: Post; at: Date } | { kind: 'slot'; at: Date })[] }[] = [];
    for (let i = 0; i < QUEUE_DAYS; i++) {
      const day = addDays(today, i);
      const key = format(day, 'yyyy-MM-dd');
      const dayPosts = queued.filter((p) => format(postDate(p), 'yyyy-MM-dd') === key);
      const slots = slotsForDay(day, schedule ?? DEFAULT_SCHEDULE).filter(
        (t) => t.getTime() > now && !dayPosts.some((p) => isSameMinute(postDate(p), t))
      );
      const items = [
        ...dayPosts.map((post) => ({ kind: 'post' as const, post, at: postDate(post) })),
        ...slots.map((at) => ({ kind: 'slot' as const, at })),
      ].sort((a, b) => a.at.getTime() - b.at.getTime());
      if (items.length) days.push({ key, date: day, items });
    }
    // Posts scheduled beyond the window still need to be visible.
    const lastKey = format(addDays(today, QUEUE_DAYS - 1), 'yyyy-MM-dd');
    queued
      .filter((p) => format(postDate(p), 'yyyy-MM-dd') > lastKey || postDate(p) < today)
      .forEach((post) => {
        const key = format(postDate(post), 'yyyy-MM-dd');
        const existing = days.find((d) => d.key === key);
        const item = { kind: 'post' as const, post, at: postDate(post) };
        if (existing) existing.items.push(item);
        else days.push({ key, date: postDate(post), items: [item] });
      });
    return days.sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [filtered, schedule]);

  const handleDelete = async (postId: string) => {
    try {
      await deletePost.mutateAsync(postId);
      toast.success(t('Post deleted'));
    } catch {
      toast.error(t('Failed to delete post'));
    }
  };

  const handleRetry = async (postId: string) => {
    toast.info(t('Retrying failed channels…'));
    await supabase.functions.invoke('publish-post', { body: { post_id: postId } });
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="flex items-center gap-2.5 text-xl font-semibold sm:text-2xl lg:text-3xl">
            <CalendarDays className="h-5 w-5 sm:h-6 sm:w-6" /> {t('Publish')}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-full border border-border bg-card p-0.5">
              {[
                { id: 'list', icon: List, label: 'List' },
                { id: 'calendar', icon: CalendarDays, label: 'Calendar' },
              ].map((v) => (
                <button
                  key={v.id}
                  onClick={() => setParam('view', v.id)}
                  aria-label={t(v.label)}
                  title={t(v.label)}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-colors sm:py-1.5',
                    view === v.id ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <v.icon className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{t(v.label)}</span>
                </button>
              ))}
            </div>
            {can.publish && <PostingScheduleEditor />}
            <Button size="sm" onClick={() => openComposer()}>
              <Plus className="h-4 w-4" /> {t('New post')}
            </Button>
          </div>
        </div>

        {/* Tabs + filters */}
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border/80">
          {view === 'list' ? (
            <div className="flex gap-5">
              {TABS.filter((tb) => tb.id !== 'approvals' || counts.approvals > 0 || !can.publish || tab === 'approvals').map((tb) => (
                <button
                  key={tb.id}
                  onClick={() => setParam('tab', tb.id)}
                  className={cn(
                    '-mb-px flex items-center gap-2 border-b-2 pb-2.5 text-sm font-semibold transition-colors',
                    tab === tb.id ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
                  )}
                >
                  {t(tb.label)}
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">{counts[tb.id]}</span>
                </button>
              ))}
            </div>
          ) : (
            <span className="pb-2.5 text-sm font-semibold">{t('All posts')}</span>
          )}
          <div className="scrollbar-none -mx-4 flex w-[calc(100%+2rem)] items-center gap-1.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0">
            <TagPicker value={tagFilter} onChange={setTagFilter} label={t('Tags')} className="h-7 shrink-0" />
            <button
              onClick={() => setChannel('all')}
              className={cn(
                'shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                channel === 'all' ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:text-foreground'
              )}
            >
              {t('All channels')}
            </button>
            {channelsInUse.map((c) => {
              const Icon = PlatformIcons[c.platform];
              return (
                <button
                  key={c.key}
                  onClick={() => setChannel(c.key)}
                  title={c.connected ? c.label : t('{{name}} · disconnected', { name: c.label })}
                  className={cn(
                    'flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors',
                    channel === c.key ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:text-foreground',
                    !c.connected && channel !== c.key && 'border-dashed opacity-60'
                  )}
                >
                  <Icon className="h-3 w-3" /> {c.label}
                </button>
              );
            })}
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-24 w-full rounded-2xl" />)}
          </div>
        ) : view === 'calendar' ? (
          <CalendarView posts={filtered} />
        ) : tab === 'queue' && queueDays.length > 0 ? (
          <div className="space-y-8">
            {queueDays.map((d) => (
              <section key={d.key} className="space-y-3">
                <h2 className="text-sm font-semibold">{dayLabel(d.date)}</h2>
                {d.items.map((item) =>
                  item.kind === 'post' ? (
                    <PostRow
                      key={item.post.id}
                      post={item.post}
                      onDelete={handleDelete}
                      onRetry={handleRetry}
                      deleting={deletePost.isPending}
                    />
                  ) : (
                    <EmptySlot key={item.at.toISOString()} at={item.at} />
                  )
                )}
              </section>
            ))}
            <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" /> {t('Showing your posting slots for the next {{count}} days', { count: QUEUE_DAYS })}
            </p>
          </div>
        ) : grouped.length === 0 ? (
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-border py-16 text-center">
            <p className="max-w-sm text-sm text-muted-foreground">{t(TABS.find((tb) => tb.id === tab)!.empty)}</p>
            <Button size="sm" onClick={() => openComposer()}>
              <Plus className="h-4 w-4" /> {t('Create a post')}
            </Button>
          </div>
        ) : (
          <div className="space-y-8">
            {grouped.map((g) => (
              <section key={g.key} className="space-y-3">
                <h2 className="text-sm font-semibold">{dayLabel(g.date)}</h2>
                {g.posts.map((p) => (
                  <PostRow key={p.id} post={p} onDelete={handleDelete} onRetry={handleRetry} deleting={deletePost.isPending} />
                ))}
              </section>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
