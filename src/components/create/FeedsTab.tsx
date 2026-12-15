import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { formatDistanceToNow } from '@/lib/dates';
import { toast } from 'sonner';
import { ExternalLink, Lightbulb, Loader2, PenLine, Plus, Rss, Sparkles, Trash2, X } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useComposer } from '@/components/composer/ComposerContext';
import {
  useAddFeed,
  useFeedItems,
  useFeeds,
  useRemoveFeed,
  useSaveIdea,
  type ContentFeed,
  type FeedItem,
} from '@/hooks/useCreate';
import { cn } from '@/lib/utils';

const CURATED = [
  { title: 'Social Media Examiner', url: 'https://www.socialmediaexaminer.com/feed/', topic: 'Social media' },
  { title: 'Sprout Social Insights', url: 'https://sproutsocial.com/insights/feed/', topic: 'Social media' },
  { title: 'HubSpot Marketing', url: 'https://blog.hubspot.com/marketing/rss.xml', topic: 'Marketing' },
  { title: 'Fast Company', url: 'https://www.fastcompany.com/latest/rss', topic: 'Business' },
  { title: 'TechCrunch', url: 'https://techcrunch.com/feed/', topic: 'Tech' },
  { title: 'Smashing Magazine', url: 'https://www.smashingmagazine.com/feed/', topic: 'Design' },
];

function FeedMark({ title, className }: { title: string; className?: string }) {
  return (
    <span className={cn('flex shrink-0 items-center justify-center rounded-md bg-pastel-peach text-[10px] font-bold text-foreground/70', className)}>
      {(title.trim()[0] ?? '#').toUpperCase()}
    </span>
  );
}

function safeDate(s: string | null) {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function ArticleCard({ item, feedTitle }: { item: FeedItem; feedTitle: string }) {
  const { openComposer } = useComposer();
  const saveIdea = useSaveIdea();
  const { t } = useTranslation();
  const date = safeDate(item.publishedAt);
  const caption = `${item.title}\n\n${item.link}`;

  return (
    <article className="flex flex-col overflow-hidden rounded-3xl border border-border/80 bg-card shadow-soft">
      {item.image ? (
        <img src={item.image} alt="" loading="lazy" className="h-40 w-full object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />
      ) : (
        <div className="flex h-24 items-center justify-center bg-gradient-to-br from-pastel-sky/70 to-pastel-lilac/70">
          <Rss className="h-6 w-6 text-foreground/40" />
        </div>
      )}
      <div className="flex flex-1 flex-col p-4">
        <p className="text-[11px] font-semibold text-muted-foreground">
          {feedTitle}
          {date && ` · ${formatDistanceToNow(date, { addSuffix: true })}`}
        </p>
        <a
          href={item.link}
          target="_blank"
          rel="noreferrer"
          className="mt-1 line-clamp-2 text-[15px] font-semibold leading-snug hover:underline"
        >
          {item.title || t('Untitled article')}
        </a>
        {item.summary && <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-muted-foreground">{item.summary}</p>}
        <div className="mt-auto flex gap-2 pt-4">
          <Button size="sm" className="flex-1" onClick={() => openComposer({ initialCaption: caption })}>
            <PenLine className="h-3.5 w-3.5" /> {t('Create post')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={saveIdea.isPending}
            onClick={async () => {
              try {
                await saveIdea.mutateAsync({ title: item.title, body: `${item.summary}\n\n${item.link}`.trim(), sourceUrl: item.link });
                toast.success(t('Saved to your ideas'));
              } catch (e) {
                toast.error(e instanceof Error ? e.message : t('Could not save the idea'));
              }
            }}
            title={t('Save as idea')}
          >
            <Lightbulb className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </article>
  );
}

function FeedArticles({ feed }: { feed: ContentFeed }) {
  const { data, isLoading, error } = useFeedItems(feed.url);
  const { t } = useTranslation();
  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-72 rounded-3xl" />
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <p className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
        {error instanceof Error ? error.message : t('Could not load this feed')}
      </p>
    );
  }
  if (!data?.items.length) return <p className="text-sm text-muted-foreground">{t('This feed has no articles yet.')}</p>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {data.items.map((item, i) => (
        <ArticleCard key={`${item.link}-${i}`} item={item} feedTitle={feed.title} />
      ))}
    </div>
  );
}

export function FeedsTab({ addOpen, setAddOpen }: { addOpen: boolean; setAddOpen: (o: boolean) => void }) {
  const { data: feeds, isLoading } = useFeeds();
  const removeFeed = useRemoveFeed();
  const { t } = useTranslation();
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = feeds?.find((f) => f.id === activeId) ?? feeds?.[0];

  if (isLoading) return <Skeleton className="h-64 rounded-3xl" />;

  return (
    <>
      {!feeds?.length ? (
        <div className="grid items-center gap-8 rounded-3xl border border-border/80 bg-card p-8 shadow-soft md:grid-cols-2 md:p-12">
          <div>
            <h2 className="text-xl font-semibold">{t('Add your first feed')}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {t('Follow your favorite blogs and news sites. Their latest articles land here, ready to share or save as ideas.')}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button onClick={() => setAddOpen(true)}>
                <Plus className="h-4 w-4" /> {t('New feed')}
              </Button>
            </div>
          </div>
          <div className="space-y-2 rounded-3xl bg-gradient-to-br from-pastel-mint/70 to-pastel-sky/70 p-5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground/70">
              <Sparkles className="h-3.5 w-3.5" /> {t('Popular feeds')}
            </p>
            {CURATED.slice(0, 4).map((c) => (
              <CuratedRow key={c.url} feed={c} />
            ))}
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside className="space-y-1">
            <p className="px-2 pb-1 text-xs font-semibold text-muted-foreground">{t('Your feeds')} · {feeds.length}</p>
            {feeds.map((f) => (
              <div
                key={f.id}
                className={cn(
                  'group flex items-center gap-2 rounded-xl px-2 py-2 text-sm transition',
                  active?.id === f.id ? 'bg-card font-semibold shadow-soft' : 'text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground'
                )}
              >
                <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setActiveId(f.id)}>
                  <FeedMark title={f.title} className="h-5 w-5" />
                  <span className="truncate">{f.title}</span>
                </button>
                <button
                  onClick={async () => {
                    await removeFeed.mutateAsync(f.id);
                    toast.success(t('Feed removed'));
                  }}
                  className="opacity-0 transition hover:text-destructive group-hover:opacity-100"
                  aria-label={`${t('Remove')} ${f.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <button
              onClick={() => setAddOpen(true)}
              className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-sm font-medium text-muted-foreground transition hover:text-foreground"
            >
              <Plus className="h-4 w-4" /> {t('Add a feed')}
            </button>
          </aside>
          <div className="min-w-0 space-y-4">
            {active && (
              <>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="truncate text-lg font-semibold">{active.title}</h2>
                  {active.siteUrl && (
                    <a
                      href={active.siteUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex shrink-0 items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
                    >
                      {t('Visit site')} <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                <FeedArticles feed={active} />
              </>
            )}
          </div>
        </div>
      )}

      <AddFeedDialog open={addOpen} onOpenChange={setAddOpen} followed={feeds?.map((f) => f.url) ?? []} />
    </>
  );
}

function CuratedRow({ feed, followed }: { feed: (typeof CURATED)[number]; followed?: boolean }) {
  const addFeed = useAddFeed();
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-card/90 px-3 py-2.5">
      <FeedMark title={feed.title} className="h-6 w-6" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{feed.title}</p>
        <p className="text-[11px] text-muted-foreground">{t(feed.topic)}</p>
      </div>
      <Button
        size="sm"
        variant={followed ? 'ghost' : 'outline'}
        className="h-8"
        disabled={followed || addFeed.isPending}
        onClick={async () => {
          try {
            await addFeed.mutateAsync(feed.url);
            toast.success(t('Following {{name}}', { name: feed.title }));
          } catch (e) {
            toast.error(e instanceof Error ? e.message : t('Could not add this feed'));
          }
        }}
      >
        {addFeed.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : followed ? t('Following') : t('Follow')}
      </Button>
    </div>
  );
}

function AddFeedDialog({
  open,
  onOpenChange,
  followed,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  followed: string[];
}) {
  const [url, setUrl] = useState('');
  const addFeed = useAddFeed();


  const { t } = useTranslation();
  const submit = async () => {
    if (!url.trim()) return;
    try {
      await addFeed.mutateAsync(url);
      toast.success(t('Feed added'));
      setUrl('');
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Could not add this feed'));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-3xl [&>button]:hidden">
        <div className="flex items-center justify-between">
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
            <Rss className="h-5 w-5" /> {t('Add a feed')}
          </DialogTitle>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onOpenChange(false)} aria-label={t('Close')}>
            <X className="h-4 w-4" />
          </Button>
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={t('Paste an RSS or Atom feed URL')}
            className="h-10 rounded-full"
            autoFocus
          />
          <Button type="submit" disabled={addFeed.isPending || !url.trim()}>
            {addFeed.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : t('Add')}
          </Button>
        </form>
        <p className="text-xs text-muted-foreground">{t('Tip: most blogs have one at /feed or /rss.xml.')}</p>
        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">{t('Or pick a popular feed')}</p>
          {CURATED.map((c) => (
            <CuratedRow key={c.url} feed={c} followed={followed.includes(c.url)} />
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
