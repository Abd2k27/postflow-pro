import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { toast } from 'sonner';
import { Check, Plus, Tag as TagIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { TAG_COLORS, useSaveTag, useTags, type Tag, type TagColor } from '@/hooks/useWorkspace';
import { cn } from '@/lib/utils';

const COLOR_CYCLE = Object.keys(TAG_COLORS) as TagColor[];

export function TagChip({ tag, className }: { tag: Tag; className?: string }) {
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold', TAG_COLORS[tag.color], className)}>
      {tag.name}
    </span>
  );
}

/** Shows the tags of an item (ignores ids of deleted tags). */
export function TagList({ ids, className }: { ids: string[]; className?: string }) {
  const { data: tags } = useTags();
  const list = (tags ?? []).filter((t) => ids.includes(t.id));
  if (!list.length) return null;
  return (
    <div className={cn('flex flex-wrap gap-1', className)}>
      {list.map((t) => (
        <TagChip key={t.id} tag={t} />
      ))}
    </div>
  );
}

/** Popover to pick tags, with inline creation. */
export function TagPicker({
  value,
  onChange,
  label,
  className,
  iconOnlyOnMobile = false,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  label?: string;
  className?: string;
  /** Phones show only the tag icon until a tag is picked (crowded toolbars) */
  iconOnlyOnMobile?: boolean;
}) {
  const { data: tags } = useTags();
  const saveTag = useSaveTag();
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const selected = (tags ?? []).filter((t) => value.includes(t.id));
  const filtered = (tags ?? []).filter((t) => t.name.toLowerCase().includes(search.trim().toLowerCase()));
  const exact = (tags ?? []).some((t) => t.name.toLowerCase() === search.trim().toLowerCase());

  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  const create = async () => {
    try {
      const tag = await saveTag.mutateAsync({ name: search, color: COLOR_CYCLE[(tags?.length ?? 0) % COLOR_CYCLE.length] });
      onChange([...value, tag.id]);
      setSearch('');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Could not create the tag'));
    }
  };

  return (
    <Popover>
      <PopoverTrigger
        aria-label={label ?? t('Tags')}
        title={label ?? t('Tags')}
        className={cn(
          'flex h-8 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-semibold text-muted-foreground transition hover:text-foreground',
          className
        )}
      >
        <TagIcon className="h-3.5 w-3.5" />
        {selected.length ? (
          <span className="flex gap-1">
            {selected.slice(0, 2).map((t) => (
              <TagChip key={t.id} tag={t} />
            ))}
            {selected.length > 2 && <span>+{selected.length - 2}</span>}
          </span>
        ) : (
          <span className={cn(iconOnlyOnMobile && 'hidden sm:inline')}>{label ?? t('Tags')}</span>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 rounded-2xl p-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && search.trim() && !exact) {
              e.preventDefault();
              create();
            }
          }}
          placeholder={t('Search or create a tag')}
          className="mb-1 h-9 w-full rounded-xl bg-muted px-3 text-sm outline-none"
          autoFocus
        />
        <div className="max-h-56 overflow-y-auto">
          {filtered.map((t) => (
            <button
              key={t.id}
              onClick={() => toggle(t.id)}
              className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-muted"
            >
              <TagChip tag={t} />
              {value.includes(t.id) && <Check className="h-4 w-4" />}
            </button>
          ))}
          {search.trim() && !exact && (
            <button
              onClick={create}
              disabled={saveTag.isPending}
              className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-sm font-medium hover:bg-muted"
            >
              <Plus className="h-3.5 w-3.5" /> {t('Create “{{name}}”', { name: search.trim() })}
            </button>
          )}
          {!filtered.length && !search.trim() && (
            <p className="px-2 py-3 text-xs text-muted-foreground">{t('No tags yet. Type a name to create one.')}</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
