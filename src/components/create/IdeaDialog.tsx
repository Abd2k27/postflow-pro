import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { toast } from 'sonner';
import { ImagePlus, Images, Loader2, Trash2, X } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MediaThumb } from '@/components/MediaThumb';
import { useComposer } from '@/components/composer/ComposerContext';
import { useMediaAssets, useUploadMedia } from '@/hooks/useMediaAssets';
import { IDEA_COLUMNS, useDeleteIdea, useSaveIdea, type Idea, type IdeaStatus } from '@/hooks/useCreate';
import type { MediaAsset } from '@/types/post';
import { TagPicker } from '@/components/TagPicker';

export interface IdeaDraft {
  title?: string;
  body?: string;
  status?: IdeaStatus;
  sourceUrl?: string | null;
}

/** Create or edit an idea. "Create post" turns it into a post and moves the idea to Done. */
export function IdeaDialog({
  open,
  onOpenChange,
  idea,
  draft,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  idea?: Idea;
  draft?: IdeaDraft;
}) {
  const [title, setTitle] = useState(idea?.title ?? draft?.title ?? '');
  const [body, setBody] = useState(idea?.body ?? draft?.body ?? '');
  const [status, setStatus] = useState<IdeaStatus>(idea?.status ?? draft?.status ?? 'unassigned');
  const [media, setMedia] = useState<MediaAsset | undefined>(idea?.media);
  const [tagIds, setTagIds] = useState<string[]>(idea?.tagIds ?? []);

  const saveIdea = useSaveIdea();
  const { t } = useTranslation();
  const deleteIdea = useDeleteIdea();
  const upload = useUploadMedia();
  const { data: library } = useMediaAssets();
  const { openComposer } = useComposer();
  const busy = saveIdea.isPending || upload.isPending;

  const persist = async () => {
    if (!title.trim() && !body.trim()) {
      toast.error(t('Give your idea a title or a few words'));
      return null;
    }
    return saveIdea.mutateAsync({
      id: idea?.id,
      title: title.trim(),
      body,
      status,
      mediaId: media?.id ?? null,
      tagIds,
      ...(draft?.sourceUrl !== undefined && !idea && { sourceUrl: draft.sourceUrl }),
    });
  };

  const onSave = async () => {
    try {
      const id = await persist();
      if (!id) return;
      toast.success(idea ? t('Idea updated') : t('Idea saved'));
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Could not save the idea'));
    }
  };

  const onCreatePost = async () => {
    try {
      const id = await persist();
      if (!id) return;
      onOpenChange(false);
      openComposer({
        initialCaption: [title.trim(), body.trim()].filter(Boolean).join('\n\n'),
        initialMedia: media,
        initialTagIds: tagIds,
        onSaved: () => saveIdea.mutate({ id, status: 'done' }),
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Could not save the idea'));
    }
  };

  const onDelete = async () => {
    if (!idea) return;
    await deleteIdea.mutateAsync(idea.id);
    toast.success(t('Idea deleted'));
    onOpenChange(false);
  };

  const onFile = async (file: File) => {
    try {
      setMedia(await upload.mutateAsync(file));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Upload failed'));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-[96vw] max-w-2xl flex-col gap-0 overflow-hidden rounded-3xl p-0 [&>button]:hidden">
        <div className="flex items-center justify-between gap-3 border-b border-border/80 px-6 py-4">
          <DialogTitle className="text-lg font-semibold">{idea ? t('Edit idea') : t('Create idea')}</DialogTitle>
          <div className="flex items-center gap-2">
            <TagPicker value={tagIds} onChange={setTagIds} />
            <Select value={status} onValueChange={(v) => setStatus(v as IdeaStatus)}>
              <SelectTrigger className="h-8 w-36 rounded-full text-xs font-semibold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {IDEA_COLUMNS.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {t(c.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onOpenChange(false)} aria-label={t('Close')}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 py-5">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('Give your idea a title')}
            className="w-full bg-transparent text-xl font-semibold outline-none placeholder:text-muted-foreground/70"
            autoFocus
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t('Starting is the hardest part… jot down a hook, a few bullet points or a full caption.')}
            className="min-h-[180px] w-full resize-none bg-transparent text-[15px] leading-relaxed outline-none placeholder:text-muted-foreground"
          />
          {draft?.sourceUrl && !idea && (
            <p className="truncate text-xs text-muted-foreground">{t('Source')}: {draft.sourceUrl}</p>
          )}
          {idea?.sourceUrl && (
            <a href={idea.sourceUrl} target="_blank" rel="noreferrer" className="block truncate text-xs text-primary hover:underline">
              {t('Source')}: {idea.sourceUrl}
            </a>
          )}

          <div className="flex flex-wrap gap-3">
            {media ? (
              <div className="relative h-28 w-28 overflow-hidden rounded-xl border border-border">
                <MediaThumb media={media} className="h-full w-full" />
                <button
                  onClick={() => setMedia(undefined)}
                  className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white"
                  aria-label={t('Remove media')}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <>
                <label className="flex h-28 w-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-center text-[11px] text-muted-foreground transition hover:border-foreground/40 hover:text-foreground">
                  {upload.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
                  {t('Drag & drop or select a file')}
                  <input
                    type="file"
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
                  />
                </label>
                {(library?.length ?? 0) > 0 && (
                  <Popover>
                    <PopoverTrigger className="flex h-28 w-28 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-[11px] text-muted-foreground transition hover:border-foreground/40 hover:text-foreground">
                      <Images className="h-5 w-5" />
                      {t('From library')}
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-80 rounded-2xl p-3">
                      <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto">
                        {library!.map((asset) => (
                          <button
                            key={asset.id}
                            onClick={() => setMedia(asset)}
                            className="aspect-square overflow-hidden rounded-lg border border-border hover:ring-2 hover:ring-primary"
                          >
                            <MediaThumb media={asset} className="h-full w-full" />
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border/80 px-6 py-4">
          {idea ? (
            <Button variant="ghost" className="text-muted-foreground hover:text-destructive" onClick={onDelete}>
              <Trash2 className="h-4 w-4" /> {t('Delete')}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={onCreatePost} disabled={busy}>
              {t('Create post')}
            </Button>
            <Button onClick={onSave} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {t('Save idea')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
