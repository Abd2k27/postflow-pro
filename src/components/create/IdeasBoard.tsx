import { useTranslation } from 'react-i18next';
import { useMemo, useState } from 'react';
import { formatDistanceToNow } from '@/lib/dates';
import { Lightbulb, Plus } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { MediaThumb } from '@/components/MediaThumb';
import { IDEA_COLUMNS, useIdeas, useSaveIdea, type Idea, type IdeaStatus } from '@/hooks/useCreate';
import { cn } from '@/lib/utils';
import { IdeaDialog, type IdeaDraft } from './IdeaDialog';
import { TagList } from '@/components/TagPicker';

const COLUMN_DOT: Record<IdeaStatus, string> = {
  unassigned: 'bg-muted-foreground/50',
  todo: 'bg-pastel-sky',
  in_progress: 'bg-pastel-sun',
  done: 'bg-pastel-mint',
};

function IdeaCard({ idea, onOpen }: { idea: Idea; onOpen: () => void }) {
  return (
    <button
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/idea-id', idea.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onClick={onOpen}
      className="w-full cursor-grab overflow-hidden rounded-2xl border border-border/80 bg-card text-left shadow-soft transition hover:-translate-y-px hover:shadow-lift active:cursor-grabbing"
    >
      {idea.media && <MediaThumb media={idea.media} className="h-32 w-full" showPlay />}
      <div className="space-y-1 p-3">
        {idea.title && <p className="line-clamp-2 text-sm font-semibold">{idea.title}</p>}
        {idea.body && <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">{idea.body}</p>}
        <TagList ids={idea.tagIds} className="pt-1" />
        <p className="pt-1 text-[10px] text-muted-foreground/80">
          {formatDistanceToNow(new Date(idea.updatedAt), { addSuffix: true })}
        </p>
      </div>
    </button>
  );
}

export function IdeasBoard({ view, tagFilter = [] }: { view: 'board' | 'gallery'; tagFilter?: string[] }) {
  const { data: allIdeas, isLoading } = useIdeas();
  const ideas = useMemo(
    () => (tagFilter.length ? allIdeas?.filter((i) => i.tagIds.some((t) => tagFilter.includes(t))) : allIdeas),
    [allIdeas, tagFilter]
  );
  const saveIdea = useSaveIdea();
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<{ key: number; idea?: Idea; draft?: IdeaDraft } | null>(null);
  const [over, setOver] = useState<IdeaStatus | null>(null);

  const byColumn = useMemo(() => {
    const map: Record<IdeaStatus, Idea[]> = { unassigned: [], todo: [], in_progress: [], done: [] };
    (ideas ?? []).forEach((i) => map[i.status]?.push(i));
    return map;
  }, [ideas]);

  const open = (opts: { idea?: Idea; draft?: IdeaDraft }) => setDialog({ key: Date.now(), ...opts });

  const onDrop = (status: IdeaStatus, e: React.DragEvent) => {
    e.preventDefault();
    setOver(null);
    const id = e.dataTransfer.getData('text/idea-id');
    const idea = ideas?.find((i) => i.id === id);
    if (!idea || idea.status === status) return;
    // Dropped cards go to the top of their new column.
    const top = byColumn[status][0]?.position ?? 0;
    saveIdea.mutate({ id, status, position: top - 1 });
  };

  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-64 rounded-2xl" />
        ))}
      </div>
    );
  }

  return (
    <>
      {view === 'gallery' ? (
        (ideas?.length ?? 0) === 0 ? (
          <EmptyIdeas onCreate={() => open({})} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <button
              onClick={() => open({})}
              className="flex min-h-[160px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border text-sm font-medium text-muted-foreground transition hover:border-foreground/30 hover:text-foreground"
            >
              <Plus className="h-5 w-5" /> {t('New idea')}
            </button>
            {ideas!.map((idea) => (
              <IdeaCard key={idea.id} idea={idea} onOpen={() => open({ idea })} />
            ))}
          </div>
        )
      ) : (
        <div className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-4">
          {IDEA_COLUMNS.map((col) => (
            <div
              key={col.id}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(col.id);
              }}
              onDragLeave={() => setOver((o) => (o === col.id ? null : o))}
              onDrop={(e) => onDrop(col.id, e)}
              className={cn(
                'flex min-h-[520px] w-72 shrink-0 flex-col rounded-3xl bg-muted/60 p-3 transition-colors md:w-auto md:flex-1',
                over === col.id && 'bg-accent ring-2 ring-primary/30'
              )}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <span className={cn('h-2.5 w-2.5 rounded-full', COLUMN_DOT[col.id])} />
                  {t(col.label)}
                  <span className="rounded-full bg-card px-1.5 py-0.5 text-[11px] text-muted-foreground">
                    {byColumn[col.id].length}
                  </span>
                </p>
                <button
                  onClick={() => open({ draft: { status: col.id } })}
                  className="rounded-full p-1 text-muted-foreground transition hover:bg-card hover:text-foreground"
                  aria-label={t('New idea in {{column}}', { column: t(col.label) })}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 space-y-2.5">
                {col.id === 'unassigned' && (ideas?.length ?? 0) === 0 && (
                  <div className="rounded-2xl border border-border/80 bg-card p-3 text-xs leading-relaxed text-muted-foreground">
                    <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                      <Lightbulb className="h-4 w-4 text-warning" /> {t('Your idea board')}
                    </p>
                    {t('Save post ideas before they slip away, then drag them from To Do to Done as you turn them into posts.')}
                  </div>
                )}
                {byColumn[col.id].map((idea) => (
                  <IdeaCard key={idea.id} idea={idea} onOpen={() => open({ idea })} />
                ))}
                <button
                  onClick={() => open({ draft: { status: col.id } })}
                  className="flex w-full items-center justify-center gap-1.5 rounded-2xl py-2 text-xs font-semibold text-muted-foreground transition hover:bg-card hover:text-foreground"
                >
                  <Plus className="h-3.5 w-3.5" /> {t('New idea')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {dialog && (
        <IdeaDialog
          key={dialog.key}
          open
          onOpenChange={(o) => !o && setDialog(null)}
          idea={dialog.idea}
          draft={dialog.draft}
        />
      )}
    </>
  );
}

function EmptyIdeas({ onCreate }: { onCreate: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border py-16 text-center">
      <Lightbulb className="h-8 w-8 text-warning" />
      <p className="max-w-sm text-sm text-muted-foreground">{t('No ideas yet. Capture your first one, it only takes a few seconds.')}</p>
      <button onClick={onCreate} className="text-sm font-semibold text-primary hover:underline">
        {t('Create an idea')}
      </button>
    </div>
  );
}
