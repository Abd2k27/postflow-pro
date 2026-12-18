import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Clock, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  DEFAULT_SCHEDULE,
  usePostingSchedule,
  useSavePostingSchedule,
  type PostingSchedule,
} from '@/hooks/usePostingSchedule';
import { cn } from '@/lib/utils';

const DAYS = [
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
  { id: 0, label: 'Sun' },
];

/** Popover to edit the times of day (and days) the queue publishes at. */
export function PostingScheduleEditor() {
  const { data } = usePostingSchedule();
  const save = useSavePostingSchedule();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<PostingSchedule>(DEFAULT_SCHEDULE);
  const [newTime, setNewTime] = useState('11:00');

  useEffect(() => {
    if (open) setDraft(data ?? DEFAULT_SCHEDULE);
  }, [open, data]);

  const addTime = () => {
    if (!newTime || draft.times.includes(newTime)) return;
    setDraft((d) => ({ ...d, times: [...d.times, newTime].sort() }));
  };

  const toggleDay = (id: number) =>
    setDraft((d) => ({ ...d, days: d.days.includes(id) ? d.days.filter((x) => x !== id) : [...d.days, id] }));

  const onSave = async () => {
    if (draft.times.length === 0) return toast.error(t('Keep at least one posting time'));
    if (draft.days.length === 0) return toast.error(t('Keep at least one posting day'));
    try {
      await save.mutateAsync(draft);
      toast.success(t('Posting schedule saved'));
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Could not save the schedule'));
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-1.5 max-sm:h-9 max-sm:w-9 max-sm:p-0" aria-label={t('Posting times')} title={t('Posting times')}>
          <Clock className="h-4 w-4" /> <span className="hidden sm:inline">{t('Posting times')}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl p-4">
        <p className="text-sm font-semibold">{t('Posting schedule')}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {t("“Add to queue” fills these slots in order. Times use your device's time zone.")}
        </p>

        <p className="mb-2 mt-4 text-xs font-semibold text-muted-foreground">{t('Days')}</p>
        <div className="flex flex-wrap gap-1">
          {DAYS.map((d) => (
            <button
              key={d.id}
              onClick={() => toggleDay(d.id)}
              className={cn(
                'rounded-full px-2.5 py-1 text-xs font-semibold transition',
                draft.days.includes(d.id) ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground'
              )}
            >
              {t(d.label)}
            </button>
          ))}
        </div>

        <p className="mb-2 mt-4 text-xs font-semibold text-muted-foreground">{t('Times')}</p>
        <div className="flex flex-wrap gap-1.5">
          {draft.times.map((time) => (
            <span key={time} className="flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground">
              {time}
              <button
                onClick={() => setDraft((d) => ({ ...d, times: d.times.filter((x) => x !== time) }))}
                aria-label={`${t('Remove')} ${time}`}
                className="opacity-60 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <input
            type="time"
            value={newTime}
            onChange={(e) => setNewTime(e.target.value)}
            className="h-9 flex-1 rounded-full border border-input bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          <Button variant="outline" size="sm" onClick={addTime}>
            <Plus className="h-3.5 w-3.5" /> {t('Add')}
          </Button>
        </div>

        <Button className="mt-4 w-full" size="sm" onClick={onSave} disabled={save.isPending}>
          {t('Save schedule')}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
