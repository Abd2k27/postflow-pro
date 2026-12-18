import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { format, formatDistanceToNow } from '@/lib/dates';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, AtSign, Clock, Columns2, CornerDownRight, ExternalLink, Heart, Inbox, List, Lock, MessageCircle, MessageSquareReply, MessagesSquare, RefreshCw, Send } from 'lucide-react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { AiAskBar } from '@/components/AiAskBar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { MediaThumb } from '@/components/MediaThumb';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { usePosts } from '@/hooks/usePosts';
import { useAccounts } from '@/hooks/useAccounts';
import { usePreferences } from '@/hooks/useWorkspace';
import { useComments, useReplyToComment, type Comment, type CommentsResult } from '@/hooks/useComments';
import { useCurrentWorkspace } from '@/contexts/WorkspaceContext';
import { useAuth } from '@/contexts/AuthContext';
import { CommentTeamTools } from '@/components/community/CommentTeamTools';
import {
  commentStatus,
  matchesFilter,
  responseStats,
  stateKey,
  useCommentStates,
  type CommentFilter,
  type ResponseStats,
} from '@/hooks/useCommentStates';
import { postDate } from '@/lib/postDate';
import { cn } from '@/lib/utils';
import { PLATFORM_CONFIG, type Platform, type PlatformPost, type Post } from '@/types/post';

/** Channels whose comments we can expose today. TikTok comments need the separate TikTok API for Business (Business accounts only). */
const COMMUNITY_PLATFORMS: Platform[] = ['facebook', 'instagram', 'youtube'];
/** Read only: replying would need another YouTube permission (youtube.force-ssl), so we link to the comment. */
const READ_ONLY_PLATFORMS: Platform[] = ['youtube'];

function SupportedChannels() {
  const { t } = useTranslation();
  return (
    <div className="w-full max-w-md rounded-3xl border border-border/80 bg-card p-5 text-center shadow-soft">
      <p className="text-xs text-muted-foreground">{t('Supported channels')}</p>
      <div className="mt-3 flex justify-center gap-6">
        {COMMUNITY_PLATFORMS.map((p) => {
          const Icon = PlatformIcons[p];
          return (
            <div key={p} className="flex flex-col items-center gap-1.5">
              <span className={cn('flex h-11 w-11 items-center justify-center rounded-full', PLATFORM_TILE[p])}>
                <Icon className="h-5 w-5" />
              </span>
              <span className="text-xs font-medium">{PLATFORM_CONFIG[p].label}</span>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[11px] text-muted-foreground">{t('TikTok: coming later, for TikTok Business accounts.')}</p>
    </div>
  );
}

function Illustration() {
  return (
    <div className="relative mx-auto h-36 w-64">
      <div className="absolute left-6 top-0 w-48 rounded-2xl bg-card p-3 shadow-lift">
        <div className="flex items-center gap-2">
          <span className="h-6 w-6 rounded-full bg-pastel-lilac" />
          <span className="h-2 w-24 rounded-full bg-muted" />
          <Heart className="ml-auto h-3.5 w-3.5 fill-pastel-peach text-pastel-peach" />
        </div>
      </div>
      <div className="absolute left-0 top-12 w-56 rounded-2xl bg-card p-3 shadow-lift">
        <div className="flex items-center gap-2">
          <span className="h-6 w-6 rounded-full bg-pastel-mint" />
          <span className="h-2 w-32 rounded-full bg-muted" />
        </div>
        <div className="mt-2 h-6 rounded-lg border border-border" />
      </div>
      <div className="absolute bottom-0 left-12 w-48 rounded-2xl bg-card p-3 shadow-lift">
        <div className="flex items-center gap-2">
          <span className="h-6 w-6 rounded-full bg-pastel-sky" />
          <span className="h-2 w-20 rounded-full bg-muted" />
        </div>
      </div>
    </div>
  );
}

/** The published Facebook / Instagram channel posts of a post (the ones that can have comments). */
const commentable = (post: Post, channel: Platform | 'all') =>
  post.platformPosts.filter(
    (pp): pp is PlatformPost & { id: string } =>
      !!pp.id && pp.status === 'published' && !!pp.platformPostId && COMMUNITY_PLATFORMS.includes(pp.platform) && (channel === 'all' || pp.platform === channel)
  );

function Avatar({ comment }: { comment: Comment }) {
  // Google (YouTube) avatars refuse requests sent with a referrer from another site; a link that no
  // longer works falls back to the initial.
  const [broken, setBroken] = useState(false);
  return comment.avatar && !broken ? (
    <img
      src={comment.avatar}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className="h-8 w-8 shrink-0 rounded-full object-cover"
    />
  ) : (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pastel-lilac text-xs font-semibold uppercase">
      {comment.author.slice(0, 1) || '?'}
    </span>
  );
}

function ReplyBox({ platformPostId, comment, onDone }: { platformPostId: string; comment: Comment; onDone: () => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const send = useReplyToComment();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    send.mutate(
      { platformPostId, commentId: comment.id, message: text.trim() },
      {
        onSuccess: () => {
          toast.success(t('Reply sent'));
          setText('');
          onDone();
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : t('Could not send the reply')),
      }
    );
  };
  return (
    <form onSubmit={submit} className="mt-2 flex items-center gap-2">
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={2000}
        placeholder={t('Reply to {{name}}…', { name: comment.author || t('this comment') })}
        className="h-9 flex-1 rounded-full border border-input bg-background px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <Button type="submit" size="icon" className="h-9 w-9" disabled={!text.trim() || send.isPending} aria-label={t('Send reply')}>
        <Send className="h-4 w-4" />
      </Button>
    </form>
  );
}

function CommentCard({
  comment,
  platform,
  platformPostId,
  canReply,
  replyingTo,
  setReplyingTo,
  context,
}: {
  comment: Comment;
  platform: Platform;
  platformPostId: string;
  canReply: boolean;
  replyingTo: string | null;
  setReplyingTo: (id: string | null) => void;
  /** Shown above the comment in the list view: the post it was left on */
  context?: string;
}) {
  const { t } = useTranslation();
  const Icon = PlatformIcons[platform];
  const replying = replyingTo === comment.id;
  return (
    <div className="rounded-2xl border border-border/70 bg-card p-3.5">
      {context && <p className="mb-2 line-clamp-1 text-[11px] text-muted-foreground">{t('On')} « {context} »</p>}
      <div className="flex gap-3">
        <Avatar comment={comment} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-sm font-semibold">{comment.author || t('Someone')}</span>
            <span className={cn('flex h-4 w-4 items-center justify-center rounded-full', PLATFORM_TILE[platform])}>
              <Icon className="h-2 w-2" />
            </span>
            <span className="text-[11px] text-muted-foreground">{formatDistanceToNow(new Date(comment.created_at), { addSuffix: true })}</span>
          </div>
          <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{comment.text}</p>
          <div className="mt-1.5 flex items-center gap-3 text-xs text-muted-foreground">
            {!!comment.likes && (
              <span className="flex items-center gap-1">
                <Heart className="h-3 w-3" /> {comment.likes}
              </span>
            )}
            {READ_ONLY_PLATFORMS.includes(platform) ? (
              comment.url && (
                <a href={comment.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 font-semibold hover:text-foreground">
                  {t('Reply on {{network}}', { network: PLATFORM_CONFIG[platform].label })} <ExternalLink className="h-3 w-3" />
                </a>
              )
            ) : (
              canReply && (
                <button onClick={() => setReplyingTo(replying ? null : comment.id)} className="font-semibold hover:text-foreground">
                  {replying ? t('Cancel') : t('Reply')}
                </button>
              )
            )}
          </div>

          {comment.replies.length > 0 && (
            <div className="mt-2.5 space-y-2.5 border-l-2 border-border pl-3">
              {comment.replies.map((r) => (
                <div key={r.id} className="flex gap-2.5">
                  <CornerDownRight className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2">
                      <span className="text-xs font-semibold">{r.author || t('Someone')}</span>
                      {r.own && <span className="rounded-full bg-accent px-1.5 text-[10px] font-semibold text-accent-foreground">{t('You')}</span>}
                      <span className="text-[11px] text-muted-foreground">{formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</span>
                    </div>
                    <p className="whitespace-pre-wrap break-words text-sm">{r.text}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {replying && <ReplyBox platformPostId={platformPostId} comment={comment} onDone={() => setReplyingTo(null)} />}
          {!comment.own && <CommentTeamTools comment={comment} platform={platform} platformPostId={platformPostId} />}
        </div>
      </div>
    </div>
  );
}

/** Why the comments of some channels could not be read. */
function CommentErrors({ errors }: { errors: { platform: Platform; error: string }[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const deleted = errors.filter((e) => e.error === 'deleted');
  const others = errors.filter((e) => e.error !== 'deleted');
  if (errors.length === 0) return null;
  if (others.length === 0)
    return (
      <p className="flex items-center gap-2 rounded-2xl bg-muted px-4 py-3 text-xs text-muted-foreground">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
        {t('This post no longer exists on {{channels}}.', {
          channels: [...new Set(deleted.map((e) => PLATFORM_CONFIG[e.platform].label))].join(', '),
        })}
      </p>
    );
  const reconnect = others.filter((e) => e.error !== 'failed');
  return (
    <div className="flex items-start gap-2.5 rounded-2xl bg-pastel-sun/50 px-4 py-3 text-xs leading-relaxed">
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <div className="flex-1">
        {reconnect.length > 0 ? (
          <>
            {t('PostFlow Pro needs your permission to read and answer comments on {{channels}}. Reconnect the channel and accept the comment permissions.', {
              channels: [...new Set(reconnect.map((e) => PLATFORM_CONFIG[e.platform].label))].join(', '),
            })}{' '}
            <button onClick={() => navigate('/accounts')} className="font-semibold underline underline-offset-2">
              {t('Go to Channels')}
            </button>
          </>
        ) : (
          t('Some comments could not be loaded. Try again in a moment.')
        )}
      </div>
    </div>
  );
}

function collectErrors(posts: Post[], data: CommentsResult | undefined, channel: Platform | 'all') {
  const out: { platform: Platform; error: string }[] = [];
  for (const p of posts)
    for (const pp of commentable(p, channel)) {
      const e = data?.[pp.id]?.error;
      if (e && !out.some((o) => o.platform === pp.platform && o.error === e)) out.push({ platform: pp.platform, error: e });
    }
  return out;
}

/** Keeps the comments that match the status filter. */
function useFiltered<T extends { c: Comment; pp: { platform: Platform } }>(threads: T[], filter: CommentFilter) {
  const { data: states } = useCommentStates();
  const { user } = useAuth();
  return threads.filter(({ c, pp }) => matchesFilter(filter, c, states?.get(stateKey(pp.platform, c.id)), user?.id));
}

function NoMatch() {
  const { t } = useTranslation();
  return <p className="py-10 text-center text-sm text-muted-foreground">{t('No comment matches this filter.')}</p>;
}

function NoComments({ text }: { text: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <Illustration />
      <div>
        <h2 className="text-base font-semibold">{t('No comments yet')}</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>
      </div>
    </div>
  );
}

/** Comments of one post, on each of its Facebook / Instagram channels. */
function PostComments({ post, channel, canReply, filter }: { post: Post; channel: Platform | 'all'; canReply: boolean; filter: CommentFilter }) {
  const { t } = useTranslation();
  const channels = commentable(post, channel);
  const { data, isLoading, isFetching, refetch, error } = useComments(channels.map((pp) => pp.id));
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const threads = channels.flatMap((pp) => (data?.[pp.id]?.comments ?? []).map((c) => ({ c, pp })));
  threads.sort((a, b) => new Date(b.c.created_at).getTime() - new Date(a.c.created_at).getTime());
  const shown = useFiltered(threads, filter);

  return (
    <div className="space-y-3 p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-muted-foreground">
          {t('Comments')} · {threads.length}
        </p>
        <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} /> {t('Refresh')}
        </Button>
      </div>
      {error && <CommentErrors errors={[{ platform: channels[0]?.platform ?? 'facebook', error: 'failed' }]} />}
      <CommentErrors errors={collectErrors([post], data, channel)} />
      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-20 w-full rounded-2xl" />
          ))}
        </div>
      ) : threads.length === 0 ? (
        !error && collectErrors([post], data, channel).length === 0 && <NoComments text={t('When people comment on this post, their comments will show up here and you can reply without leaving PostFlow Pro.')} />
      ) : shown.length === 0 ? (
        <NoMatch />
      ) : (
        shown.map(({ c, pp }) => (
          <CommentCard
            key={c.id}
            comment={c}
            platform={pp.platform}
            platformPostId={pp.id}
            canReply={canReply}
            replyingTo={replyingTo}
            setReplyingTo={setReplyingTo}
          />
        ))
      )}
    </div>
  );
}

/** Latest comments across the most recent posts. */
function AllComments({ posts, channel, canReply, filter }: { posts: Post[]; channel: Platform | 'all'; canReply: boolean; filter: CommentFilter }) {
  const { t } = useTranslation();
  // The 20 most recent channel posts
  const channels = posts.flatMap((p) => commentable(p, channel).map((pp) => ({ pp, post: p }))).slice(0, 20);
  const { data, isLoading, isFetching, refetch, error } = useComments(channels.map((c) => c.pp.id));
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const threads = channels.flatMap(({ pp, post }) => (data?.[pp.id]?.comments ?? []).map((c) => ({ c, pp, post })));
  threads.sort((a, b) => new Date(b.c.created_at).getTime() - new Date(a.c.created_at).getTime());
  const shown = useFiltered(threads, filter);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-3 p-4">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-muted-foreground">
            {t('Latest comments')} · {threads.length}
          </p>
          <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} /> {t('Refresh')}
          </Button>
        </div>
        {error && <CommentErrors errors={[{ platform: 'facebook', error: 'failed' }]} />}
        <CommentErrors errors={collectErrors(posts, data, channel).filter((e) => e.error !== 'deleted')} />
        {isLoading ? (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 w-full rounded-2xl" />)
        ) : threads.length === 0 ? (
          !error && collectErrors(posts, data, channel).every((e) => e.error === 'deleted') && <NoComments text={t('Comments on your Facebook, Instagram and YouTube posts will show up here, in a single inbox.')} />
        ) : shown.length === 0 ? (
          <NoMatch />
        ) : (
          shown.map(({ c, pp, post }) => (
            <CommentCard
              key={c.id}
              comment={c}
              platform={pp.platform}
              platformPostId={pp.id}
              canReply={canReply}
              replyingTo={replyingTo}
              setReplyingTo={setReplyingTo}
              context={post.caption || t('Untitled post')}
            />
          ))
        )}
      </div>
    </div>
  );
}

function PostItem({ post, active, onClick }: { post: Post; active: boolean; onClick: () => void }) {
  const { timeFmt } = usePreferences();
  const { t } = useTranslation();
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex w-full gap-3 rounded-2xl p-2.5 text-left transition',
        active ? 'bg-card shadow-soft' : 'hover:bg-foreground/[0.04]'
      )}
    >
      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-muted">
        {post.media && <MediaThumb media={post.media} className="h-full w-full" showPlay={false} />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {post.platformPosts
            .filter((pp) => COMMUNITY_PLATFORMS.includes(pp.platform))
            .map((pp) => {
              const Icon = PlatformIcons[pp.platform];
              return (
                <span key={pp.id ?? pp.platform} className={cn('flex h-4 w-4 items-center justify-center rounded-full', PLATFORM_TILE[pp.platform])}>
                  <Icon className="h-2 w-2" />
                </span>
              );
            })}
          <span className="text-[11px] text-muted-foreground">{format(postDate(post), `d MMM, ${timeFmt}`)}</span>
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs">{post.caption || t('Untitled post')}</p>
      </div>
    </button>
  );
}

function formatDelay(ms: number, t: TFunction) {
  const min = Math.round(ms / 60000);
  if (min < 60) return t('{{count}} min', { count: Math.max(1, min) });
  const h = Math.round(min / 60);
  if (h < 48) return t('{{count}} h', { count: h });
  return t('{{count}} days', { count: Math.round(h / 24) });
}

const FILTERS: { id: CommentFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'todo', label: 'To handle' },
  { id: 'replied', label: 'Replied' },
  { id: 'done', label: 'Done' },
  { id: 'mine', label: 'Assigned to me' },
];

/** Response figures and status filters of the team. */
function TeamBar({
  stats,
  counts,
  filter,
  setFilter,
  loading,
}: {
  stats: ResponseStats;
  counts: Record<CommentFilter, number>;
  filter: CommentFilter;
  setFilter: (f: CommentFilter) => void;
  loading: boolean;
}) {
  const { t } = useTranslation();
  const tiles = [
    {
      icon: Inbox,
      label: t('To handle'),
      value: loading ? '…' : String(stats.todo),
      hint: stats.oldestTodo ? t('Oldest: {{date}}', { date: formatDistanceToNow(new Date(stats.oldestTodo), { addSuffix: true }) }) : t('All caught up'),
      tone: 'bg-pastel-sun text-amber-900 dark:text-amber-200',
    },
    {
      icon: MessageSquareReply,
      label: t('Response rate'),
      value: loading || stats.rate === null ? '–' : `${Math.round(stats.rate * 100)} %`,
      hint: t('{{replied}} of {{total}} comments', { replied: stats.replied, total: stats.total }),
      tone: 'bg-pastel-mint text-emerald-900 dark:text-emerald-200',
    },
    {
      icon: Clock,
      label: t('Average response time'),
      value: loading || stats.avgResponseMs === null ? '–' : formatDelay(stats.avgResponseMs, t),
      hint: t('Time to your first reply'),
      tone: 'bg-pastel-sky text-sky-900 dark:text-sky-200',
    },
  ];
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="scrollbar-none -mx-4 flex w-[calc(100%+2rem)] gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              'flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
              filter === f.id ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:text-foreground'
            )}
          >
            {t(f.label)}
            {!loading && <span className={cn('rounded-full px-1.5 text-[10px]', filter === f.id ? 'bg-background/20' : 'bg-muted')}>{counts[f.id]}</span>}
          </button>
        ))}
      </div>
      <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:flex-wrap" title={t('Over the comments of your 20 latest posts')}>
        {tiles.map((k) => (
          <div key={k.label} className="flex flex-col items-start gap-1.5 rounded-2xl border border-border/80 bg-card px-2.5 py-2 shadow-soft sm:flex-row sm:items-center sm:gap-2.5 sm:px-3" title={k.hint}>
            <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full', k.tone)}>
              <k.icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] leading-tight text-muted-foreground">{k.label}</p>
              <p className="text-sm font-semibold leading-tight">
                {k.value} <span className="hidden text-[10px] font-normal text-muted-foreground sm:inline">{k.hint}</span>
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Community() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'mentions' ? 'mentions' : 'comments';
  const view = params.get('view') === 'list' ? 'list' : 'posts';
  const [channel, setChannel] = useState<Platform | 'all'>('all');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [filter, setFilter] = useState<CommentFilter>('all');
  const { data: states } = useCommentStates();
  const { user } = useAuth();

  const { data: posts, isLoading } = usePosts();
  const { data: accounts } = useAccounts();
  const { can } = useCurrentWorkspace();
  // Reminder channels are published by hand: PostFlow Pro cannot read their comments
  const connected = (accounts ?? []).filter((a) => a.connected && a.connectionMode !== 'reminder' && COMMUNITY_PLATFORMS.includes(a.platform));

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next, { replace: true });
  };

  const sent = useMemo(
    () =>
      (posts ?? [])
        .filter((p) =>
          p.platformPosts.some(
            (pp) => COMMUNITY_PLATFORMS.includes(pp.platform) && pp.status === 'published' && !!pp.platformPostId && (channel === 'all' || pp.platform === channel)
          )
        )
        .sort((a, b) => postDate(b).getTime() - postDate(a).getTime()),
    [posts, channel]
  );
  const active = sent.find((p) => p.id === activeId) ?? sent[0];

  // What the AI Assistant answers from: the latest comments (same posts as the List view, so cached)
  const aiChannels = useMemo(() => sent.flatMap((p) => commentable(p, channel).map((pp) => ({ pp, post: p }))).slice(0, 20), [sent, channel]);
  const { data: aiComments } = useComments(tab === 'comments' ? aiChannels.map((c) => c.pp.id) : []);
  const aiContext = useMemo(() => {
    const one = (s: string, max: number) => s.replace(/\s+/g, ' ').slice(0, max);
    const threads = aiChannels.flatMap(({ pp, post }) => (aiComments?.[pp.id]?.comments ?? []).map((c) => ({ c, pp, post })));
    threads.sort((a, b) => new Date(b.c.created_at).getTime() - new Date(a.c.created_at).getTime());
    // Commenters' names and @handles are never sent to the AI provider (Meta and other platforms'
    // data terms): each person becomes "Commenter N", so repeat commenters can still be spotted.
    const aliases = new Map<string, string>();
    const alias = (author?: string | null) => {
      if (!author) return 'someone';
      if (!aliases.has(author)) aliases.set(author, `Commenter ${aliases.size + 1}`);
      return aliases.get(author)!;
    };
    const clean = (s: string, max: number) => one(s, max).replace(/@[\w.]+/g, '@someone');
    const lines = threads.slice(0, 60).map(({ c, pp, post }) => {
      const replies = c.replies.map((r) => `${r.own ? 'Reply from the account owner' : `Reply from ${alias(r.author)}`}: "${clean(r.text, 200)}"`).join(' | ');
      return `- ${PLATFORM_CONFIG[pp.platform].label}, on "${one(post.caption || 'Untitled post', 80)}", ${c.own ? 'the account owner' : alias(c.author)} (${c.created_at.slice(0, 10)}${c.likes ? `, ${c.likes} likes` : ''}): "${clean(c.text, 300)}"${replies ? ` -> ${replies}` : ' -> no reply yet'}`;
    });
    const s = responseStats(threads.map(({ c, pp }) => ({ c, platform: pp.platform })), states);
    return [
      `Latest comments on the user's posts (${threads.length} comments on ${aiChannels.length} channel posts):`,
      `Team follow-up: ${s.todo} to handle, ${s.replied} replied` +
        (s.rate !== null ? `, response rate ${Math.round(s.rate * 100)}%` : '') +
        (s.avgResponseMs !== null ? `, average response time ${Math.round(s.avgResponseMs / 60000)} minutes` : '') +
        '.',
      ...lines,
    ].join('\n');
  }, [aiChannels, aiComments, states]);

  // Response figures and filter counts, over the latest comments
  const items = useMemo(
    () => aiChannels.flatMap(({ pp }) => (aiComments?.[pp.id]?.comments ?? []).map((c) => ({ c, platform: pp.platform }))),
    [aiChannels, aiComments]
  );
  const stats = useMemo(() => responseStats(items, states), [items, states]);
  const counts = useMemo(() => {
    const out: Record<CommentFilter, number> = { all: 0, todo: 0, replied: 0, done: 0, mine: 0 };
    for (const { c, platform } of items) {
      if (c.own) continue;
      const st = states?.get(stateKey(platform, c.id));
      out.all++;
      out[commentStatus(c, st)]++;
      if (user && st?.assignedTo === user.id) out.mine++;
    }
    return out;
  }, [items, states, user]);

  return (
    <DashboardLayout>
      <div className="mx-auto flex max-w-7xl flex-col gap-4 sm:gap-5 md:h-[calc(100vh-7rem)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="flex items-center gap-2.5 text-xl font-semibold sm:text-2xl lg:text-3xl">
            <MessagesSquare className="h-5 w-5 sm:h-6 sm:w-6" /> {t('Community')}
          </h1>
          {tab === 'comments' && (
            <div className="flex rounded-full border border-border bg-card p-0.5">
              {[
                { id: 'posts', icon: Columns2, label: 'By post' },
                { id: 'list', icon: List, label: 'List' },
              ].map((v) => (
                <button
                  key={v.id}
                  onClick={() => setParam('view', v.id)}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                    view === v.id ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <v.icon className="h-3.5 w-3.5" /> {t(v.label)}
                </button>
              ))}
            </div>
          )}
        </div>

        {tab === 'comments' && (
          <AiAskBar
            context={aiContext}
            contextLabel={t('Answers use the latest comments shown in Community.')}
            placeholder={t('Ask the AI Assistant about your comments…')}
            questions={[
              { label: t('Summarize the comments'), question: t('Summarize what people say in my latest comments.') },
              { label: t('Which ones need a reply?'), question: t('Which comments still need a reply, and what could I answer?') },
            ]}
          />
        )}

        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border/80">
          <div className="flex gap-5">
            {[
              { id: 'comments', label: 'Comments', icon: MessageCircle },
              { id: 'mentions', label: 'Mentions', icon: AtSign },
            ].map((tb) => (
              <button
                key={tb.id}
                onClick={() => setParam('tab', tb.id)}
                className={cn(
                  '-mb-px flex items-center gap-1.5 border-b-2 pb-2.5 text-sm font-semibold transition-colors',
                  tab === tb.id ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                <tb.icon className="h-3.5 w-3.5" /> {t(tb.label)}
              </button>
            ))}
          </div>
          <div className="scrollbar-none -mx-4 flex w-[calc(100%+2rem)] gap-1.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0">
            {(['all', ...COMMUNITY_PLATFORMS] as const).map((p) => {
              const Icon = p === 'all' ? null : PlatformIcons[p];
              return (
                <button
                  key={p}
                  onClick={() => setChannel(p)}
                  className={cn(
                    'flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                    channel === p ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:text-foreground'
                  )}
                >
                  {Icon && <Icon className="h-3 w-3" />} {p === 'all' ? t('All channels') : PLATFORM_CONFIG[p].label}
                </button>
              );
            })}
          </div>
        </div>

        {tab === 'comments' && connected.length > 0 && sent.length > 0 && (
          <TeamBar stats={stats} counts={counts} filter={filter} setFilter={setFilter} loading={!aiComments} />
        )}

        <div className="flex min-h-[24rem] flex-col overflow-hidden rounded-3xl border border-border/80 bg-muted/40 md:min-h-0 md:flex-1 [&>*]:flex-1">
          {isLoading ? (
            <Skeleton className="h-full w-full" />
          ) : tab === 'mentions' ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
              <AtSign className="h-10 w-10 text-muted-foreground/60" />
              <div>
                <h2 className="text-lg font-semibold">{t('Mentions will appear here')}</h2>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
                  {t('See when people tag your Instagram account or Facebook Page, and jump into the conversation.')}
                </p>
              </div>
              <p className="flex items-center gap-1.5 rounded-full bg-pastel-sun/50 px-3 py-1.5 text-xs">
                <Lock className="h-3.5 w-3.5" /> {t('Coming soon, pending Meta approval')}
              </p>
            </div>
          ) : connected.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-5 p-8 text-center">
              <Illustration />
              <div>
                <h2 className="text-lg font-semibold">{t('Connect a channel to see your conversations')}</h2>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
                  {t('Connect a Facebook Page or an Instagram professional account to bring their comments here.')}
                </p>
              </div>
              <Button onClick={() => navigate('/accounts')}>{t('Connect a channel')}</Button>
              <SupportedChannels />
            </div>
          ) : sent.length === 0 ? (
            <NoComments text={t('Publish a post on Facebook or Instagram: its comments will show up here.')} />
          ) : view === 'list' ? (
            <AllComments posts={sent} channel={channel} canReply={can.publish} filter={filter} />
          ) : (
            <div className="grid md:h-full md:grid-cols-[300px_minmax(0,1fr)]">
              <aside className="max-h-56 overflow-y-auto border-b border-border/80 p-2 md:max-h-none md:min-h-0 md:border-b-0 md:border-r">
                <p className="px-2 pb-2 pt-1 text-xs font-semibold text-muted-foreground">{t('Posts')} · {sent.length}</p>
                {sent.map((p) => (
                  <PostItem key={p.id} post={p} active={active?.id === p.id} onClick={() => setActiveId(p.id)} />
                ))}
              </aside>
              <section className="flex min-h-0 flex-col bg-card">
                {active && (
                  <div className="flex items-center gap-3 border-b border-border/80 p-4">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-muted">
                      {active.media && <MediaThumb media={active.media} className="h-full w-full" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium">{active.caption || t('Untitled post')}</p>
                      <button onClick={() => navigate(`/post/${active.id}`)} className="mt-0.5 text-xs font-semibold text-primary hover:underline">
                        {t('View post')}
                      </button>
                    </div>
                  </div>
                )}
                <div className="md:min-h-0 md:flex-1 md:overflow-y-auto">
                  {active && <PostComments key={active.id} post={active} channel={channel} canReply={can.publish} filter={filter} />}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
