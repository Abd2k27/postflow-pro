import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Copy, ExternalLink, Hash, Link2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { format } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { useCurrentWorkspace } from '@/contexts/WorkspaceContext';
import { useAccounts } from '@/hooks/useAccounts';
import {
  bioUrl,
  parseHashtags,
  shortUrl,
  useBioPage,
  useDeleteHashtagGroup,
  useDeleteShortLink,
  useHashtagGroups,
  useSaveBioPage,
  useSaveHashtagGroup,
  useShortLinks,
  type BioPage,
  type BioTheme,
  type HashtagGroup,
} from '@/hooks/useContentTools';
import { BIO_THEMES, BioPageView } from '@/pages/BioPage';

function Block({ title, description, children, action }: { title: string; description?: string; children?: React.ReactNode; action?: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <section className="rounded-3xl border border-border/80 bg-card p-4 shadow-soft sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{t(title)}</h2>
          {description && <p className="mt-1 max-w-xl text-sm text-muted-foreground">{t(description)}</p>}
        </div>
        {action}
      </div>
      {children && <div className="mt-5">{children}</div>}
    </section>
  );
}

async function copy(text: string, message: string) {
  await navigator.clipboard.writeText(text);
  toast.success(message);
}

/* ---------------- Hashtags ---------------- */

function HashtagGroupDialog({ group, onClose }: { group?: HashtagGroup; onClose: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(group?.name ?? '');
  const [text, setText] = useState(group?.hashtags.join(' ') ?? '');
  const save = useSaveHashtagGroup();
  const tags = parseHashtags(text);
  const submit = async () => {
    try {
      await save.mutateAsync({ id: group?.id, name, hashtags: tags });
      toast.success(group ? t('Hashtag group updated') : t('Hashtag group created'));
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Could not save the hashtag group'));
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg rounded-3xl">
        <DialogTitle>{group ? t('Edit hashtag group') : t('New hashtag group')}</DialogTitle>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Name, e.g. Food, Travel, Launch')} autoFocus />
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('#coffee #barista #morning (spaces or commas)')}
          className="min-h-[120px] w-full resize-none rounded-xl border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
        />
        <p className={cn('text-xs', tags.length > 30 ? 'text-destructive' : 'text-muted-foreground')}>
          {t('{{count}} hashtags', { count: tags.length })}
          {tags.length > 30 && ` · ${t('Instagram allows up to 30 hashtags per post.')}`}
        </p>
        <div className="flex justify-end">
          <Button onClick={submit} disabled={save.isPending}>
            {t('Save')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function HashtagsSection() {
  const { t } = useTranslation();
  const { data: groups, isLoading } = useHashtagGroups();
  const del = useDeleteHashtagGroup();
  const [dialog, setDialog] = useState<{ key: number; group?: HashtagGroup } | null>(null);
  return (
    <Block
      title="Hashtag groups"
      description="Save the hashtag sets you use often and add them to a post in one click from the composer."
      action={
        <Button size="sm" onClick={() => setDialog({ key: Date.now() })}>
          <Plus className="h-4 w-4" /> {t('New group')}
        </Button>
      }
    >
      {isLoading ? (
        <Skeleton className="h-16 rounded-2xl" />
      ) : !groups?.length ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-10 text-center">
          <Hash className="h-7 w-7 text-muted-foreground" />
          <p className="font-semibold">{t('No hashtag groups yet')}</p>
          <p className="max-w-sm text-sm text-muted-foreground">{t('Group the hashtags of a theme once (food, travel, a product launch) and reuse them in every post.')}</p>
        </div>
      ) : (
        <div className="divide-y divide-border/70 rounded-2xl border border-border/80">
          {groups.map((g) => (
            <div key={g.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  {g.name} <span className="font-normal text-muted-foreground">· {g.hashtags.length}</span>
                </p>
                <p className="truncate text-xs text-primary">{g.hashtags.join(' ')}</p>
              </div>
              <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => copy(g.hashtags.join(' '), t('Hashtags copied'))} aria-label={t('Copy')}>
                <Copy className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setDialog({ key: Date.now(), group: g })}>
                {t('Edit')}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 hover:text-destructive"
                onClick={async () => {
                  await del.mutateAsync(g.id);
                  toast.success(t('Hashtag group deleted'));
                }}
                aria-label={`${t('Delete')} ${g.name}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
      {dialog && <HashtagGroupDialog key={dialog.key} group={dialog.group} onClose={() => setDialog(null)} />}
    </Block>
  );
}

/* ---------------- Short links ---------------- */

export function LinksSection() {
  const { t } = useTranslation();
  const { data: links, isLoading } = useShortLinks();
  const del = useDeleteShortLink();
  return (
    <Block
      title="Short links"
      description="Links shortened from the composer. Each click on a short link is counted here."
    >
      {isLoading ? (
        <Skeleton className="h-16 rounded-2xl" />
      ) : !links?.length ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-10 text-center">
          <Link2 className="h-7 w-7 text-muted-foreground" />
          <p className="font-semibold">{t('No short links yet')}</p>
          <p className="max-w-sm text-sm text-muted-foreground">{t('In the composer, click “Shorten links”: every link in your text becomes a short link that counts clicks.')}</p>
        </div>
      ) : (
        <div className="divide-y divide-border/70 rounded-2xl border border-border/80">
          {links.map((l) => (
            <div key={l.code} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{shortUrl(l.code).replace(/^https?:\/\//, '')}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {l.url} · {format(new Date(l.createdAt), 'd MMM')}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-pastel-mint px-2.5 py-0.5 text-xs font-semibold">
                {t('{{count}} clicks', { count: l.clicks })}
              </span>
              <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => copy(shortUrl(l.code), t('Link copied'))} aria-label={t('Copy')}>
                <Copy className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 hover:text-destructive"
                onClick={async () => {
                  await del.mutateAsync(l.code);
                  toast.success(t('Short link deleted. It no longer redirects.'));
                }}
                aria-label={t('Delete')}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </Block>
  );
}

/* ---------------- Link in bio ---------------- */

const EMPTY_PAGE: BioPage = { slug: '', title: '', bio: '', avatarUrl: null, theme: 'light', links: [{ title: '', url: '' }], published: false };

export function BioSection() {
  const { t } = useTranslation();
  const { current, can } = useCurrentWorkspace();
  const { data: page, isLoading } = useBioPage();
  const { data: accounts } = useAccounts();
  const save = useSaveBioPage();
  const [draft, setDraft] = useState<BioPage | null>(null);

  useEffect(() => {
    if (isLoading || draft) return;
    const avatar = (accounts ?? []).find((a) => a.connected && a.avatarUrl)?.avatarUrl ?? null;
    setDraft(
      page ?? {
        ...EMPTY_PAGE,
        title: current?.name ?? '',
        slug: (current?.name ?? '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30),
        avatarUrl: avatar,
      }
    );
  }, [isLoading, page, draft, accounts, current?.name]);

  if (isLoading || !draft) return <Skeleton className="h-96 rounded-3xl" />;

  const set = (patch: Partial<BioPage>) => setDraft((d) => ({ ...d!, ...patch }));
  const setLink = (i: number, patch: Partial<BioPage['links'][number]>) =>
    set({ links: draft.links.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const move = (i: number, dir: -1 | 1) => {
    const links = [...draft.links];
    [links[i], links[i + dir]] = [links[i + dir], links[i]];
    set({ links });
  };
  const avatars = [...new Set((accounts ?? []).filter((a) => a.connected && a.avatarUrl).map((a) => a.avatarUrl!))];

  const submit = async (published = draft.published) => {
    try {
      await save.mutateAsync({ ...draft, published });
      set({ published });
      toast.success(published ? t('Your page is online') : t('Page saved'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Could not save the page'));
    }
  };

  return (
    <Block
      title="Link in bio"
      description="A small public page with all your links. Put its address in your Instagram or TikTok bio."
      action={
        page?.published ? (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => copy(bioUrl(page.slug), t('Link copied'))}>
              <Copy className="h-4 w-4" /> {t('Copy link')}
            </Button>
            <Button size="sm" variant="outline" asChild>
              <a href={bioUrl(page.slug)} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" /> {t('Open')}
              </a>
            </Button>
          </div>
        ) : undefined
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          <div>
            <label className="text-xs font-semibold">{t('Page address')}</label>
            <div className="mt-1 flex items-center rounded-xl border border-input bg-card pl-3 text-sm focus-within:ring-2 focus-within:ring-ring">
              <span className="shrink-0 text-muted-foreground">{bioUrl('').replace(/^https?:\/\//, '')}</span>
              <input
                value={draft.slug}
                onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '') })}
                className="h-10 min-w-0 flex-1 bg-transparent outline-none"
                maxLength={30}
                disabled={!can.publish}
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold">{t('Name')}</label>
            <Input className="mt-1" value={draft.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} disabled={!can.publish} />
          </div>
          <div>
            <label className="text-xs font-semibold">{t('Short bio')}</label>
            <textarea
              value={draft.bio}
              maxLength={300}
              onChange={(e) => set({ bio: e.target.value })}
              disabled={!can.publish}
              className="mt-1 min-h-[70px] w-full resize-none rounded-xl border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          {avatars.length > 0 && (
            <div>
              <label className="text-xs font-semibold">{t('Photo')}</label>
              <div className="mt-1 flex gap-2">
                <button
                  type="button"
                  onClick={() => set({ avatarUrl: null })}
                  className={cn('h-10 w-10 rounded-full border text-[10px] text-muted-foreground', !draft.avatarUrl && 'ring-2 ring-primary')}
                >
                  {t('None')}
                </button>
                {avatars.map((url) => (
                  <button key={url} type="button" onClick={() => set({ avatarUrl: url })} className={cn('h-10 w-10 overflow-hidden rounded-full', draft.avatarUrl === url && 'ring-2 ring-primary')}>
                    <img src={url} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}
          <div>
            <label className="text-xs font-semibold">{t('Style')}</label>
            <div className="mt-1 flex gap-2">
              {(Object.keys(BIO_THEMES) as BioTheme[]).map((th) => (
                <button
                  key={th}
                  type="button"
                  onClick={() => set({ theme: th })}
                  className={cn('h-8 w-8 rounded-full border border-border', BIO_THEMES[th].page, draft.theme === th && 'ring-2 ring-primary ring-offset-2')}
                  aria-label={th}
                />
              ))}
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold">{t('Links')}</label>
            <div className="mt-1 space-y-2">
              {draft.links.map((l, i) => (
                <div key={i} className="flex gap-2">
                  <Input placeholder={t('Title, e.g. My shop')} value={l.title} onChange={(e) => setLink(i, { title: e.target.value })} disabled={!can.publish} />
                  <Input placeholder="https://…" value={l.url} onChange={(e) => setLink(i, { url: e.target.value })} disabled={!can.publish} />
                  <div className="flex shrink-0">
                    <Button variant="ghost" size="icon" className="h-10 w-8" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('Move up')}>
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-10 w-8" disabled={i === draft.links.length - 1} onClick={() => move(i, 1)} aria-label={t('Move down')}>
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-10 w-8 hover:text-destructive" onClick={() => set({ links: draft.links.filter((_, j) => j !== i) })} aria-label={t('Delete')}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
              {draft.links.length < 20 && can.publish && (
                <Button variant="outline" size="sm" onClick={() => set({ links: [...draft.links, { title: '', url: '' }] })}>
                  <Plus className="h-4 w-4" /> {t('Add a link')}
                </Button>
              )}
            </div>
          </div>
          {can.publish && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <Switch checked={draft.published} onCheckedChange={(v) => submit(v)} disabled={save.isPending} />
                {draft.published ? t('Online') : t('Offline')}
              </label>
              <Button onClick={() => submit()} disabled={save.isPending}>
                {t('Save')}
              </Button>
            </div>
          )}
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold text-muted-foreground">{t('Preview')}</p>
          <div className="h-[520px] overflow-hidden rounded-3xl border border-border">
            <BioPageView page={{ ...draft, links: draft.links.filter((l) => l.title) }} compact />
          </div>
        </div>
      </div>
    </Block>
  );
}
