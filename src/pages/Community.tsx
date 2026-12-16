import { useTranslation } from 'react-i18next';
import { useMemo, useState } from 'react';
import { format } from '@/lib/dates';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AtSign, Columns2, Heart, List, Lock, MessageCircle, MessagesSquare, Send } from 'lucide-react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { MediaThumb } from '@/components/MediaThumb';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { usePosts } from '@/hooks/usePosts';
import { useAccounts } from '@/hooks/useAccounts';
import { usePreferences } from '@/hooks/useWorkspace';
import { postDate } from '@/lib/postDate';
import { cn } from '@/lib/utils';
import { PLATFORM_CONFIG, type Platform, type Post } from '@/types/post';

/** Channels whose comments we can expose today. TikTok comments need the separate TikTok API for Business (Business accounts only). */
const COMMUNITY_PLATFORMS: Platform[] = ['facebook', 'instagram'];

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

function CommentsLocked({ post }: { post?: Post }) {
  const { t } = useTranslation();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 p-8 text-center">
      <Illustration />
      <div>
        <h2 className="text-balance text-lg font-semibold">{t('Reply to all your comments in one place ✨')}</h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
          {post
            ? t('Comments on this post will show up here, and you will be able to reply without leaving PostFlow Pro.')
            : t('Stop juggling apps. Every comment on your Facebook and Instagram posts, in a single, calm inbox.')}
        </p>
      </div>
      <div className="flex max-w-md items-start gap-2.5 rounded-2xl bg-pastel-sun/50 px-4 py-3 text-left text-xs leading-relaxed">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          {t('Comment access is coming soon: we are requesting the comment permissions from Meta. Until then, reply from the Facebook or Instagram app.')}
        </span>
      </div>
      <SupportedChannels />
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

export default function Community() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'mentions' ? 'mentions' : 'comments';
  const view = params.get('view') === 'list' ? 'list' : 'posts';
  const [channel, setChannel] = useState<Platform | 'all'>('all');
  const [activeId, setActiveId] = useState<string | null>(null);

  const { data: posts, isLoading } = usePosts();
  const { data: accounts } = useAccounts();
  const connected = (accounts ?? []).filter((a) => a.connected && COMMUNITY_PLATFORMS.includes(a.platform));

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
            (pp) => COMMUNITY_PLATFORMS.includes(pp.platform) && pp.status === 'published' && (channel === 'all' || pp.platform === channel)
          )
        )
        .sort((a, b) => postDate(b).getTime() - postDate(a).getTime()),
    [posts, channel]
  );
  const active = sent.find((p) => p.id === activeId) ?? sent[0];

  return (
    <DashboardLayout>
      <div className="mx-auto flex h-[calc(100vh-7rem)] max-w-7xl flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="flex items-center gap-2.5 text-2xl font-semibold sm:text-3xl">
            <MessagesSquare className="h-6 w-6" /> {t('Community')}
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
          <div className="flex gap-1.5 pb-2">
            {(['all', ...COMMUNITY_PLATFORMS] as const).map((p) => {
              const Icon = p === 'all' ? null : PlatformIcons[p];
              return (
                <button
                  key={p}
                  onClick={() => setChannel(p)}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                    channel === p ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:text-foreground'
                  )}
                >
                  {Icon && <Icon className="h-3 w-3" />} {p === 'all' ? t('All channels') : PLATFORM_CONFIG[p].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden rounded-3xl border border-border/80 bg-muted/40">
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
          ) : view === 'list' || sent.length === 0 ? (
            <CommentsLocked />
          ) : (
            <div className="grid h-full md:grid-cols-[300px_minmax(0,1fr)]">
              <aside className="min-h-0 overflow-y-auto border-r border-border/80 p-2">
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
                <div className="min-h-0 flex-1 overflow-y-auto">
                  <CommentsLocked post={active} />
                </div>
                <div className="flex items-center gap-2 border-t border-border/80 p-3">
                  <input
                    disabled
                    placeholder={t('Replying will be available once comment access is approved')}
                    className="h-10 flex-1 rounded-full border border-input bg-muted/50 px-4 text-sm"
                  />
                  <Button size="icon" disabled aria-label={t('Send reply')}>
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
