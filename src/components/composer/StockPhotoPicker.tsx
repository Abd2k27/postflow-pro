import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { downloadStockPhoto, useStockPhotos, type StockPhoto } from '@/hooks/useContentTools';

/** Search free Pexels photos and hand the chosen one back as a File (then uploaded like any other file). */
export function StockPhotoPicker({
  open,
  onOpenChange,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (file: File) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const { data, isLoading, error } = useStockPhotos(query, page);

  const pick = async (photo: StockPhoto) => {
    setLoadingId(photo.id);
    try {
      onPick(await downloadStockPhoto(photo));
      onOpenChange(false);
    } catch {
      toast.error(t('Could not add this photo. Try another one.'));
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col gap-4 rounded-3xl">
        <DialogTitle>{t('Free photos')}</DialogTitle>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(draft.trim());
            setPage(1);
          }}
        >
          <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('Search photos (coffee, beach, office…)')} autoFocus />
          <Button type="submit" variant="outline">
            <Search className="h-4 w-4" /> {t('Search')}
          </Button>
        </form>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : error ? (
            <p className="py-16 text-center text-sm text-muted-foreground">{(error as Error).message || t('The photo library is not available right now.')}</p>
          ) : !data?.photos.length ? (
            <p className="py-16 text-center text-sm text-muted-foreground">{t('No photos found. Try another word.')}</p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {data.photos.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => pick(p)}
                  disabled={loadingId !== null}
                  className="group relative aspect-square overflow-hidden rounded-xl bg-muted hover:ring-2 hover:ring-primary"
                  title={p.alt}
                >
                  <img src={p.thumb} alt={p.alt} loading="lazy" className="h-full w-full object-cover" />
                  <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 px-2 pb-1 pt-4 text-left text-[10px] text-white opacity-0 transition group-hover:opacity-100">
                    {p.photographer}
                  </span>
                  {loadingId === p.id && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/40">
                      <Loader2 className="h-5 w-5 animate-spin text-white" />
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <a href="https://www.pexels.com" target="_blank" rel="noopener noreferrer" className="hover:underline">
            {t('Photos provided by Pexels')}
          </a>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
              {t('Previous')}
            </Button>
            <Button size="sm" variant="ghost" disabled={!data?.hasMore} onClick={() => setPage((p) => p + 1)}>
              {t('Next')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
