import { useTranslation } from 'react-i18next';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { BookmarkPlus, Compass, FolderHeart, Lightbulb, PenLine, Search, Trash2, X } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlatformIcons, PLATFORM_TILE, LIVE_PLATFORMS } from '@/components/PlatformIcon';
import { useComposer } from '@/components/composer/ComposerContext';
import { useDeleteTemplate, useSaveIdea, useSaveTemplate, useUserTemplates } from '@/hooks/useCreate';
import { TEMPLATES, TEMPLATE_CATEGORIES, type PostTemplate } from '@/lib/templates';
import { PLATFORM_CONFIG, type Platform } from '@/types/post';
import { cn } from '@/lib/utils';

type Source = 'explore' | 'mine';

interface CardTemplate {
  id: string;
  emoji: string;
  title: string;
  category: string;
  platforms: Platform[];
  body: string;
  mine?: boolean;
}

/** Highlight [placeholders] so people see what to replace. */
function Body({ text, className }: { text: string; className?: string }) {
  return (
    <p className={cn('whitespace-pre-wrap', className)}>
      {text.split(/(\[[^\]]+\])/g).map((part, i) =>
        part.startsWith('[') ? (
          <span key={i} className="rounded bg-pastel-sun/70 px-0.5 text-foreground">
            {part}
          </span>
        ) : (
          part
        )
      )}
    </p>
  );
}

function TemplateCard({ t, onOpen }: { t: CardTemplate; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="group flex h-full flex-col rounded-3xl border border-border/80 bg-card p-4 text-left shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift"
    >
      <span className="text-xl">{t.emoji}</span>
      <p className="mt-2 text-[15px] font-semibold leading-snug">{t.title}</p>
      <div className="mt-3 flex-1 overflow-hidden rounded-2xl bg-muted/60 p-3">
        <Body text={t.body} className="line-clamp-5 text-[11px] leading-relaxed text-muted-foreground" />
      </div>
      <div className="mt-3 flex gap-1">
        {t.platforms.map((p) => {
          const Icon = PlatformIcons[p];
          return (
            <span key={p} className={cn('flex h-5 w-5 items-center justify-center rounded-full', PLATFORM_TILE[p])}>
              <Icon className="h-2.5 w-2.5" />
            </span>
          );
        })}
      </div>
    </button>
  );
}

export function TemplatesTab({ newTemplateOpen, setNewTemplateOpen }: { newTemplateOpen: boolean; setNewTemplateOpen: (o: boolean) => void }) {
  const [source, setSource] = useState<Source>('explore');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | 'all'>('all');
  const [network, setNetwork] = useState<Platform | 'all'>('all');
  const [selected, setSelected] = useState<CardTemplate | null>(null);

  const { data: mine } = useUserTemplates();
  const { t: tr, i18n } = useTranslation();
  const { openComposer } = useComposer();
  const saveIdea = useSaveIdea();
  const deleteTemplate = useDeleteTemplate();

  const all: CardTemplate[] = useMemo(
    () =>
      source === 'explore'
        ? TEMPLATES.map((x: PostTemplate) => ({ ...x, title: tr(x.title), body: tr(x.body), category: tr(x.category) }))
        : (mine ?? []).map((t) => ({
            id: t.id,
            emoji: '📝',
            title: t.title,
            category: t.category,
            platforms: LIVE_PLATFORMS,
            body: t.body,
            mine: true,
          })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source, mine, i18n.language]
  );

  const filtered = all.filter((t) => {
    const q = query.trim().toLowerCase();
    if (q && !`${t.title} ${t.body} ${t.category}`.toLowerCase().includes(q)) return false;
    if (category !== 'all' && t.category !== category) return false;
    if (network !== 'all' && !t.platforms.includes(network)) return false;
    return true;
  });

  const categories = source === 'explore' ? TEMPLATE_CATEGORIES.map((c) => tr(c)) : [...new Set(all.map((t) => t.category))];
  const groups = categories
    .map((c) => ({ category: c, items: filtered.filter((t) => t.category === c) }))
    .filter((g) => g.items.length > 0);

  const applyTemplate = (t: CardTemplate) => {
    setSelected(null);
    openComposer({ initialCaption: t.body });
  };

  const saveAsIdea = async (t: CardTemplate) => {
    try {
      await saveIdea.mutateAsync({ title: t.title, body: t.body, status: 'unassigned' });
      toast.success(tr('Saved to your ideas'));
      setSelected(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tr('Could not save the idea'));
    }
  };

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="rounded-3xl bg-gradient-to-br from-pastel-lilac/70 via-pastel-sky/60 to-pastel-mint/60 px-6 py-10 text-center">
        <h2 className="text-balance text-2xl font-semibold tracking-tight sm:text-3xl">{tr('Let’s find something to post')}</h2>
        <div className="relative mx-auto mt-5 max-w-xl">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr('Search templates')}
            className="h-12 rounded-full border-0 pl-11 shadow-soft"
          />
        </div>
        <div className="mt-4 flex justify-center gap-2">
          {[
            { id: 'explore' as const, label: 'Explore', icon: Compass },
            { id: 'mine' as const, label: 'My templates', icon: FolderHeart },
          ].map((s) => (
            <button
              key={s.id}
              onClick={() => {
                setSource(s.id);
                setCategory('all');
              }}
              className={cn(
                'flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
                source === s.id ? 'bg-foreground text-background' : 'bg-card/80 text-muted-foreground hover:text-foreground'
              )}
            >
              <s.icon className="h-3.5 w-3.5" /> {tr(s.label)}
            </button>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setCategory('all')}
          className={cn(
            'rounded-full border px-3 py-1 text-xs font-semibold transition',
            category === 'all' ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:text-foreground'
          )}
        >
          {tr('All')}
        </button>
        {categories.map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-semibold transition',
              category === c ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:text-foreground'
            )}
          >
            {c}
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-border" />
        {LIVE_PLATFORMS.map((p) => {
          const Icon = PlatformIcons[p];
          return (
            <button
              key={p}
              onClick={() => setNetwork(network === p ? 'all' : p)}
              title={PLATFORM_CONFIG[p].label}
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded-full border transition',
                network === p ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:text-foreground'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          );
        })}
      </div>

      {groups.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border py-14 text-center text-sm text-muted-foreground">
          {source === 'mine' && all.length === 0 ? (
            <>
              <p>{tr('You haven’t saved any template yet.')}</p>
              <Button size="sm" variant="outline" onClick={() => setNewTemplateOpen(true)}>
                <PenLine className="h-4 w-4" /> {tr('New template')}
              </Button>
            </>
          ) : (
            <p>{tr('No template matches your search.')}</p>
          )}
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.category} className="space-y-3">
            <h3 className="text-sm font-semibold">{g.category}</h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {g.items.map((t) => (
                <TemplateCard key={t.id} t={t} onOpen={() => setSelected(t)} />
              ))}
            </div>
          </section>
        ))
      )}

      {/* Template detail */}
      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-lg rounded-3xl p-0 [&>button]:hidden">
          {selected && (
            <>
              <div className="flex items-start justify-between gap-3 px-6 pt-6">
                <div>
                  <span className="text-2xl">{selected.emoji}</span>
                  <DialogTitle className="mt-1 text-lg font-semibold">{selected.title}</DialogTitle>
                  <p className="text-xs text-muted-foreground">{selected.category}</p>
                </div>
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelected(null)} aria-label={tr('Close')}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="mx-6 rounded-2xl bg-muted/60 p-4">
                <Body text={selected.body} className="text-sm leading-relaxed" />
              </div>
              <p className="px-6 text-xs text-muted-foreground">{tr('Replace the highlighted [parts] with your own words.')}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/80 px-6 py-4">
                {selected.mine ? (
                  <Button
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={async () => {
                      await deleteTemplate.mutateAsync(selected.id);
                      toast.success(tr('Template deleted'));
                      setSelected(null);
                    }}
                  >
                    <Trash2 className="h-4 w-4" /> {tr('Delete')}
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => saveAsIdea(selected)} disabled={saveIdea.isPending}>
                    <Lightbulb className="h-4 w-4" /> {tr('Save as idea')}
                  </Button>
                  <Button onClick={() => applyTemplate(selected)}>
                    <PenLine className="h-4 w-4" /> {tr('Use template')}
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <NewTemplateDialog open={newTemplateOpen} onOpenChange={setNewTemplateOpen} onSaved={() => setSource('mine')} />
    </div>
  );
}

function NewTemplateDialog({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('');
  const save = useSaveTemplate();
  const { t: tr } = useTranslation();

  const submit = async () => {
    if (!title.trim() || !body.trim()) return toast.error(tr('Add a name and the template text'));
    try {
      await save.mutateAsync({ title: title.trim(), body, category: category.trim() });
      toast.success(tr('Template saved'));
      setTitle('');
      setBody('');
      setCategory('');
      onOpenChange(false);
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tr('Could not save the template'));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-3xl">
        <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
          <BookmarkPlus className="h-5 w-5" /> {tr('New template')}
        </DialogTitle>
        <div className="space-y-3">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr('Template name, e.g. Weekly product tip')} />
          <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder={tr('Category (optional)')} />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={tr('Write the post structure. Use [brackets] for the parts to fill in each time.')}
            className="min-h-[180px] w-full resize-none rounded-xl border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {tr('Cancel')}
          </Button>
          <Button onClick={submit} disabled={save.isPending}>
            {tr('Save template')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
