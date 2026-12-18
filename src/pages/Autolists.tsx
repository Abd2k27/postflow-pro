import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { format } from '@/lib/dates';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Images,
  Loader2,
  Pencil,
  Plus,
  Repeat,
  Rss,
  Trash2,
  X,
} from 'lucide-react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MediaThumb } from '@/components/MediaThumb';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { useAccounts } from '@/hooks/useAccounts';
import { useMediaAssets } from '@/hooks/useMediaAssets';
import { usePosts } from '@/hooks/usePosts';
import { usePreferences } from '@/hooks/useWorkspace';
import { useCurrentWorkspace } from '@/contexts/WorkspaceContext';
import {
  AUTOLIST_PLATFORMS,
  type Autolist,
  type AutolistItem,
  useAutolistItems,
  useAutolists,
  useDeleteAutolist,
  useDeleteAutolistItem,
  useSaveAutolist,
  useSaveAutolistItem,
  useSetAutolistActive,
  useSwapAutolistItems,
} from '@/hooks/useAutolists';
import { channelLabel } from '@/lib/channels';
import { cn } from '@/lib/utils';
import type { MediaAsset } from '@/types/post';

const DAYS = [1, 2, 3, 4, 5, 6, 0];
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function scheduleSummary(list: Pick<Autolist, 'days' | 'times'>, t: (k: string) => string) {
  const days = list.days.length === 7 ? t('Every day') : DAYS.filter((d) => list.days.includes(d)).map((d) => t(DAY_LABELS[d])).join(', ');
  return `${days} · ${list.times.join(', ')}`;
}

/* ---------- Settings ---------- */

function SettingsForm({ list, onSaved }: { list?: Autolist; onSaved: (id: string) => void }) {
  const { t } = useTranslation();
  const { data: accounts } = useAccounts();
  const save = useSaveAutolist();
  const usable = (accounts ?? []).filter((a) => a.connected && AUTOLIST_PLATFORMS.includes(a.platform));
  const [name, setName] = useState(list?.name ?? '');
  const [accountIds, setAccountIds] = useState<string[]>(list?.accountIds ?? []);
  const [days, setDays] = useState<number[]>(list?.days ?? [1, 2, 3, 4, 5]);
  const [times, setTimes] = useState<string[]>(list?.times ?? ['09:00']);
  const [repeat, setRepeat] = useState(list?.repeat ?? true);
  const [feedUrl, setFeedUrl] = useState(list?.feedUrl ?? '');
  const [newTime, setNewTime] = useState('12:00');

  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const onSave = async () => {
    try {
      const id = await save.mutateAsync({ id: list?.id, name, accountIds, days, times, repeat, feedUrl: feedUrl || null });
      toast.success(t('List saved'));
      onSaved(id);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Could not save the list'));
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-muted-foreground">{t('Name')}</label>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. Evergreen tips, Blog articles')} />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-muted-foreground">{t('Channels')}</label>
        {usable.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('Connect a Facebook Page, an Instagram account or LinkedIn first.')}</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {usable.map((a) => {
              const Icon = PlatformIcons[a.platform];
              const on = accountIds.includes(a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAccountIds((ids) => toggle(ids, a.id))}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                    on ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Icon className="h-3 w-3" /> {channelLabel(a)}
                </button>
              );
            })}
          </div>
        )}
        <p className="text-[11px] text-muted-foreground">
          {t('TikTok and YouTube ask for choices on every post (privacy, title), so they are not available in autolists. Instagram only receives posts with an image or a video.')}
        </p>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-muted-foreground">{t('Publishing days')}</label>
        <div className="flex flex-wrap gap-1.5">
          {DAYS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays((ds) => toggle(ds, d))}
              className={cn(
                'h-8 min-w-[3rem] rounded-full border px-2 text-xs font-semibold transition-colors',
                days.includes(d) ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:text-foreground'
              )}
            >
              {t(DAY_LABELS[d])}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-muted-foreground">{t('Times')}</label>
        <div className="flex flex-wrap items-center gap-1.5">
          {[...times].sort().map((tm) => (
            <span key={tm} className="flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-xs font-semibold">
              {tm}
              <button type="button" onClick={() => setTimes((ts) => ts.filter((x) => x !== tm))} aria-label={t('Remove {{time}}', { time: tm })}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          <Input type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} className="h-8 w-28" aria-label={t('New time')} />
          <Button type="button" size="sm" variant="outline" className="h-8" onClick={() => newTime && setTimes((ts) => [...new Set([...ts, newTime])])}>
            <Plus className="h-3.5 w-3.5" /> {t('Add')}
          </Button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          {t('Times in your time zone ({{zone}}).', { zone: Intl.DateTimeFormat().resolvedOptions().timeZone })}
        </p>
      </div>

      <div className="flex items-start justify-between gap-4 rounded-2xl border border-border/80 p-3">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <Repeat className="h-3.5 w-3.5" /> {t('Start over when finished')}
          </p>
          <p className="text-xs text-muted-foreground">{t('Once every post went out, the list starts again from the first one.')}</p>
        </div>
        <Switch checked={repeat} onCheckedChange={setRepeat} aria-label={t('Start over when finished')} />
      </div>

      <div className="space-y-1.5">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <Rss className="h-3.5 w-3.5" /> {t('RSS feed (optional)')}
        </label>
        <Input value={feedUrl} onChange={(e) => setFeedUrl(e.target.value)} placeholder="https://example.com/feed" />
        <p className="text-[11px] text-muted-foreground">{t('New articles are added to the list automatically, with their title and link (checked every hour).')}</p>
      </div>

      <div className="flex justify-end">
        <Button onClick={onSave} disabled={save.isPending}>
          {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} {list ? t('Save') : t('Create the list')}
        </Button>
      </div>
    </div>
  );
}

/* ---------- Items ---------- */

function ItemForm({ listId, item, onDone }: { listId: string; item?: AutolistItem; onDone: () => void }) {
  const { t } = useTranslation();
  const save = useSaveAutolistItem();
  const { data: library } = useMediaAssets();
  const [caption, setCaption] = useState(item?.caption ?? '');
  const [media, setMedia] = useState<MediaAsset | undefined>(item?.media);

  const onSave = async () => {
    try {
      await save.mutateAsync({ listId, id: item?.id, caption, mediaId: media?.id ?? null });
      if (!item) {
        setCaption('');
        setMedia(undefined);
      }
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Could not save the post'));
    }
  };

  return (
    <div className="space-y-2 rounded-2xl border border-border/80 bg-card p-3">
      <textarea
        value={caption}
        onChange={(e) => setCaption(e.target.value)}
        placeholder={t('Write the post…')}
        className="min-h-[90px] w-full resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {media ? (
            <div className="relative h-12 w-12 overflow-hidden rounded-lg border border-border">
              <MediaThumb media={media} className="h-full w-full" />
              <button onClick={() => setMedia(undefined)} className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white" aria-label={t('Remove media')}>
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          ) : (
            (library?.length ?? 0) > 0 && (
              <Popover>
                <PopoverTrigger className="flex items-center gap-1.5 rounded-full border border-dashed border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground">
                  <Images className="h-3.5 w-3.5" /> {t('From library')}
                </PopoverTrigger>
                <PopoverContent align="start" className="w-80 rounded-2xl p-3">
                  <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto">
                    {library!.map((asset) => (
                      <button key={asset.id} onClick={() => setMedia(asset)} className="aspect-square overflow-hidden rounded-lg border border-border hover:ring-2 hover:ring-primary">
                        <MediaThumb media={asset} className="h-full w-full" />
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            )
          )}
        </div>
        <div className="flex gap-2">
          {item && (
            <Button size="sm" variant="ghost" onClick={onDone}>
              {t('Cancel')}
            </Button>
          )}
          <Button size="sm" onClick={onSave} disabled={save.isPending}>
            {item ? t('Save') : t('Add to the list')}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ItemsSection({ listId }: { listId: string }) {
  const { t } = useTranslation();
  const { data: items, isLoading } = useAutolistItems(listId);
  const del = useDeleteAutolistItem();
  const swap = useSwapAutolistItems();
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <ItemForm listId={listId} onDone={() => undefined} />
      {isLoading ? (
        <Skeleton className="h-16 w-full rounded-2xl" />
      ) : !items?.length ? (
        <p className="py-4 text-center text-sm text-muted-foreground">{t('No post in this list yet.')}</p>
      ) : (
        <ol className="space-y-2">
          {items.map((item, i) =>
            editing === item.id ? (
              <li key={item.id}>
                <ItemForm listId={listId} item={item} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <li key={item.id} className="flex items-start gap-3 rounded-2xl border border-border/70 bg-card p-3">
                <span className="mt-0.5 w-5 shrink-0 text-xs font-semibold text-muted-foreground">{i + 1}</span>
                {item.media && (
                  <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-border">
                    <MediaThumb media={item.media} className="h-full w-full" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 whitespace-pre-wrap break-words text-sm">{item.caption || t('(media only)')}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    {item.source === 'rss' && (
                      <span className="flex items-center gap-1">
                        <Rss className="h-3 w-3" /> RSS
                      </span>
                    )}
                    {item.timesScheduled > 0
                      ? t('Scheduled {{count}} times', { count: item.timesScheduled })
                      : t('Not published yet')}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <Button size="icon" variant="ghost" className="h-7 w-7" disabled={i === 0} onClick={() => swap.mutate([item, items[i - 1]])} aria-label={t('Move up')}>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" disabled={i === items.length - 1} onClick={() => swap.mutate([item, items[i + 1]])} aria-label={t('Move down')}>
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditing(item.id)} aria-label={t('Edit')}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7 hover:text-destructive" onClick={() => del.mutate(item.id)} aria-label={t('Delete')}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            )
          )}
        </ol>
      )}
    </div>
  );
}

/* ---------- Editor ---------- */

function AutolistEditor({ list, open, onOpenChange }: { list?: Autolist; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useTranslation();
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [tab, setTab] = useState<'posts' | 'settings'>(list ? 'posts' : 'settings');
  const { data: lists } = useAutolists();
  const current = lists?.find((l) => l.id === (list?.id ?? createdId)) ?? list;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{current ? current.name : t('New autolist')}</DialogTitle>
          <DialogDescription>{t('Posts in this list go out by themselves, in order, at the times you choose.')}</DialogDescription>
        </DialogHeader>
        {current && (
          <div className="flex gap-1 rounded-full bg-muted p-1 text-xs font-semibold">
            {(['posts', 'settings'] as const).map((v) => (
              <button
                key={v}
                onClick={() => setTab(v)}
                className={cn('flex-1 rounded-full px-3 py-1.5 transition-colors', tab === v ? 'bg-card shadow-soft' : 'text-muted-foreground')}
              >
                {v === 'posts' ? t('Posts ({{count}})', { count: current.itemCount }) : t('Settings')}
              </button>
            ))}
          </div>
        )}
        {current && tab === 'posts' ? (
          <ItemsSection listId={current.id} />
        ) : (
          <SettingsForm
            key={current?.id ?? 'new'}
            list={current}
            onSaved={(id) => {
              setCreatedId(id);
              setTab('posts');
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Page ---------- */

function ListCard({ list, onOpen, nextPost, canEdit }: { list: Autolist; onOpen: () => void; nextPost?: Date; canEdit: boolean }) {
  const { t } = useTranslation();
  const { timeFmt } = usePreferences();
  const { data: accounts } = useAccounts();
  const setActive = useSetAutolistActive();
  const del = useDeleteAutolist();
  const [confirm, setConfirm] = useState(false);
  const channels = (accounts ?? []).filter((a) => list.accountIds.includes(a.id));

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card p-4 shadow-soft sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <button onClick={onOpen} className="min-w-0 text-left">
          <h3 className="truncate text-base font-semibold hover:underline">{list.name}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{scheduleSummary(list, t)}</p>
        </button>
        <Switch
          checked={list.active}
          disabled={!canEdit || setActive.isPending}
          onCheckedChange={(active) =>
            setActive.mutate(
              { id: list.id, active },
              {
                onSuccess: () => toast.success(active ? t('List turned on: its next posts are in your queue') : t('List paused: its planned posts were removed')),
                onError: (e) => toast.error(e instanceof Error ? e.message : t('Could not update the list')),
              }
            )
          }
          aria-label={list.active ? t('Pause the list') : t('Turn the list on')}
        />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {channels.map((a) => {
          const Icon = PlatformIcons[a.platform];
          return (
            <span key={a.id} title={channelLabel(a)} className={cn('flex h-6 w-6 items-center justify-center rounded-full', PLATFORM_TILE[a.platform], !a.connected && 'opacity-40')}>
              <Icon className="h-3 w-3" />
            </span>
          );
        })}
        <span className="ml-1 text-xs text-muted-foreground">
          {t('{{count}} posts', { count: list.itemCount })}
          {list.repeat && ` · ${t('repeats')}`}
          {list.feedUrl && ' · RSS'}
        </span>
      </div>
      {list.lastError && (
        <p className="flex items-center gap-1.5 rounded-xl bg-pastel-sun/60 px-3 py-2 text-xs">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {t(list.lastError)}
        </p>
      )}
      <div className="mt-auto flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <CalendarClock className="h-3.5 w-3.5" />
          {list.active
            ? nextPost
              ? t('Next post: {{date}}', { date: format(nextPost, `EEE d MMM, ${timeFmt}`) })
              : t('No post planned in the next 24 hours')
            : t('Paused')}
        </span>
        {canEdit && (
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={onOpen}>
              <Pencil className="h-3 w-3" /> {t('Edit')}
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs hover:text-destructive" onClick={() => setConfirm(true)} aria-label={t('Delete')}>
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>
        )}
      </div>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('Delete “{{name}}”?', { name: list.name })}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('The list, its posts and the posts it planned that have not gone out yet are deleted. Posts already published stay on your channels.')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('Cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => del.mutate(list.id, { onSuccess: () => toast.success(t('List deleted')) })}>{t('Delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function Autolists() {
  const { t } = useTranslation();
  const { data: lists, isLoading } = useAutolists();
  const { data: posts } = usePosts();
  const { can } = useCurrentWorkspace();
  const [editor, setEditor] = useState<{ list?: Autolist; key: number } | null>(null);

  // Next planned post of each list
  const nextByList = useMemo(() => {
    const m = new Map<string, Date>();
    for (const p of posts ?? []) {
      if (!p.autolistId || p.status !== 'scheduled' || !p.scheduledAt) continue;
      const at = new Date(p.scheduledAt);
      if (at.getTime() < Date.now()) continue;
      const cur = m.get(p.autolistId);
      if (!cur || at < cur) m.set(p.autolistId, at);
    }
    return m;
  }, [posts]);

  const benefits = [
    { icon: Repeat, title: t('Evergreen content'), text: t('Turn on “Start over”: once every post went out, the list begins again, so good content keeps working.') },
    { icon: Rss, title: t('Filled by your blog'), text: t('Add an RSS feed: each new article becomes a post in the list, with its title and link.') },
    { icon: CalendarClock, title: t('Set it once'), text: t('Choose days and times: the next posts appear in your queue 24 hours ahead, where you can still edit them.') },
  ];

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2.5 text-xl font-semibold sm:text-2xl lg:text-3xl">
              <Repeat className="h-5 w-5 sm:h-6 sm:w-6" /> {t('Autolists')}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">{t('Lists of posts that publish themselves on autopilot.')}</p>
          </div>
          {can.publish && (
            <Button onClick={() => setEditor({ key: Date.now() })}>
              <Plus className="h-4 w-4" /> {t('New autolist')}
            </Button>
          )}
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-40 rounded-2xl" />
            ))}
          </div>
        ) : lists?.length ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {lists.map((l) => (
              <ListCard key={l.id} list={l} nextPost={nextByList.get(l.id)} canEdit={can.publish} onOpen={() => setEditor({ list: l, key: Date.now() })} />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {benefits.map((b) => (
              <div key={b.title} className="rounded-2xl border border-border/80 bg-card p-4 shadow-soft sm:p-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-pastel-lilac">
                  <b.icon className="h-4 w-4" />
                </span>
                <h3 className="mt-3 text-sm font-semibold">{b.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{b.text}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {editor && <AutolistEditor key={editor.key} list={editor.list} open onOpenChange={(o) => !o && setEditor(null)} />}
    </DashboardLayout>
  );
}
