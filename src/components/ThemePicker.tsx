import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useSetTheme, useThemeChoice } from '@/hooks/useAppTheme';
import { ACCENTS, type ThemeMode } from '@/lib/theme';
import { cn } from '@/lib/utils';

export const THEME_MODES: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'Same as device', icon: Monitor },
];

function useSave() {
  const { t } = useTranslation();
  const setTheme = useSetTheme();
  return (patch: Parameters<typeof setTheme>[0]) =>
    setTheme(patch).then(
      () => toast.success(t('Preference saved')),
      () => toast.error(t('Could not save the preference'))
    );
}

/** Mini window preview for a mode. */
function ModePreview({ mode }: { mode: ThemeMode }) {
  const half = (dark: boolean) => (
    <div className={cn('flex h-full flex-1 gap-1 p-1.5', dark ? 'bg-[hsl(220_20%_7%)]' : 'bg-[hsl(40_33%_98%)]')}>
      <div className={cn('w-3 rounded-sm', dark ? 'bg-[hsl(220_18%_12%)]' : 'bg-[hsl(40_18%_92%)]')} />
      <div className="flex flex-1 flex-col gap-1">
        <div className={cn('h-2 w-3/4 rounded-sm', dark ? 'bg-[hsl(220_15%_22%)]' : 'bg-[hsl(40_12%_86%)]')} />
        <div className={cn('flex-1 rounded-sm', dark ? 'bg-[hsl(220_18%_10%)]' : 'bg-white')} />
        <div className="h-1.5 w-1/2 rounded-sm bg-primary" />
      </div>
    </div>
  );
  return (
    <div className="flex h-16 overflow-hidden rounded-lg border border-border">
      {mode === 'system' ? (
        <>
          {half(false)}
          {half(true)}
        </>
      ) : (
        half(mode === 'dark')
      )}
    </div>
  );
}

export function ThemeModePicker() {
  const { t } = useTranslation();
  const { mode } = useThemeChoice();
  const save = useSave();
  return (
    <div className="grid w-full max-w-md grid-cols-3 gap-2">
      {THEME_MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          onClick={() => save({ mode: m.id })}
          aria-pressed={mode === m.id}
          className={cn(
            'rounded-xl border-2 p-1.5 text-left transition-colors',
            mode === m.id ? 'border-primary' : 'border-transparent hover:border-border'
          )}
        >
          <ModePreview mode={m.id} />
          <span className="mt-1.5 flex items-center gap-1.5 px-0.5 text-xs font-semibold">
            <m.icon className="h-3.5 w-3.5" /> {t(m.label)}
          </span>
        </button>
      ))}
    </div>
  );
}

export function AccentPicker() {
  const { t } = useTranslation();
  const { accent } = useThemeChoice();
  const save = useSave();
  return (
    <div className="flex flex-wrap gap-2">
      {ACCENTS.map((a) => (
        <button
          key={a.id}
          type="button"
          title={t(a.label)}
          aria-label={t(a.label)}
          aria-pressed={accent === a.id}
          onClick={() => save({ accent: a.id })}
          className={cn(
            'flex h-9 w-9 items-center justify-center rounded-full border border-foreground/15 ring-offset-2 ring-offset-background transition-transform hover:scale-110',
            accent === a.id && 'ring-2 ring-foreground/70'
          )}
          style={{ background: `hsl(${a.light.primary})` }}
        >
          {accent === a.id && <Check className="h-4 w-4 text-white" />}
        </button>
      ))}
    </div>
  );
}
