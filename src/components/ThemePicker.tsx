import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ArrowLeftRight, Check, Monitor, Moon, Pipette, Sun } from 'lucide-react';
import { usePreviewTheme, useSetTheme, useThemeChoice } from '@/hooks/useAppTheme';
import {
  ACCENTS,
  BACKGROUND_PRESETS,
  backgroundSwatch,
  isHex,
  sanitizeTheme,
  type Background,
  type ThemeChoice,
  type ThemeMode,
} from '@/lib/theme';
import { cn } from '@/lib/utils';

export const THEME_MODES: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'Same as device', icon: Monitor },
];

const RAINBOW = 'conic-gradient(from 0deg, #f43f5e, #f97316, #eab308, #10b981, #0ea5e9, #8b5cf6, #ec4899, #f43f5e)';

/**
 * save(patch): applies and saves now (clicks).
 * live(patch): applies now, saves once the user stops dragging a color picker or slider.
 */
function useThemeEditor() {
  const { t } = useTranslation();
  const setTheme = useSetTheme();
  const preview = usePreviewTheme();
  const current = useThemeChoice();
  const timer = useRef<number>();
  const latest = useRef<ThemeChoice>(current);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const save = (patch: Partial<ThemeChoice>, quiet = false) =>
    setTheme(patch).then(
      () => !quiet && toast.success(t('Preference saved')),
      () => toast.error(t('Could not save the preference'))
    );

  const live = (patch: Partial<ThemeChoice>) => {
    latest.current = sanitizeTheme({ ...current, ...patch });
    preview(latest.current);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => save(latest.current, true), 600);
  };
  return { current, save, live };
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
  const { current, save } = useThemeEditor();
  return (
    <div className="grid w-full max-w-md grid-cols-3 gap-2">
      {THEME_MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          onClick={() => save({ mode: m.id })}
          aria-pressed={current.mode === m.id}
          className={cn(
            'rounded-xl border-2 p-1.5 text-left transition-colors',
            current.mode === m.id ? 'border-primary' : 'border-transparent hover:border-border'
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

/** A round swatch that opens the system color picker. */
function ColorInput({
  value,
  onChange,
  label,
  selected,
  className,
}: {
  value?: string;
  onChange: (hex: string) => void;
  label: string;
  selected?: boolean;
  className?: string;
}) {
  return (
    <label
      title={label}
      className={cn(
        'relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-foreground/15 ring-offset-2 ring-offset-background transition-transform hover:scale-110',
        selected && 'ring-2 ring-foreground/70',
        className
      )}
      style={{ background: value ?? RAINBOW }}
    >
      {selected ? <Check className="h-4 w-4 text-white drop-shadow" /> : !value && <Pipette className="h-4 w-4 text-white drop-shadow" />}
      <input
        type="color"
        aria-label={label}
        value={value ?? '#6366f1'}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );
}

export function AccentPicker() {
  const { t } = useTranslation();
  const { current, save, live } = useThemeEditor();
  const custom = isHex(current.accent) ? current.accent : undefined;
  return (
    <div className="flex flex-wrap gap-2">
      {ACCENTS.map((a) => (
        <button
          key={a.id}
          type="button"
          title={t(a.label)}
          aria-label={t(a.label)}
          aria-pressed={current.accent === a.id}
          onClick={() => save({ accent: a.id })}
          className={cn(
            'flex h-9 w-9 items-center justify-center rounded-full border border-foreground/15 ring-offset-2 ring-offset-background transition-transform hover:scale-110',
            current.accent === a.id && 'ring-2 ring-foreground/70'
          )}
          style={{ background: `hsl(${a.light.primary})` }}
        >
          {current.accent === a.id && <Check className="h-4 w-4 text-white" />}
        </button>
      ))}
      <ColorInput
        label={t('Custom color')}
        value={custom}
        selected={!!custom}
        onChange={(hex) => live({ accent: hex as `#${string}` })}
      />
    </div>
  );
}

const same = (a: Background, b: Background) => JSON.stringify(a) === JSON.stringify(b);

export function BackgroundPicker() {
  const { t } = useTranslation();
  const { current, save, live } = useThemeEditor();
  const bg = current.background;
  const isPreset = BACKGROUND_PRESETS.some((p) => same(p.value, bg));

  const tile = (key: string, label: string, swatch: string, selected: boolean, onClick: () => void) => (
    <button key={key} type="button" onClick={onClick} aria-pressed={selected} className="group flex flex-col items-center gap-1.5">
      <span
        className={cn(
          'flex h-12 w-12 items-center justify-center rounded-2xl border border-foreground/10 ring-offset-2 ring-offset-background transition-transform group-hover:scale-105',
          selected && 'ring-2 ring-primary'
        )}
        style={{ background: swatch }}
      >
        {selected && <Check className="h-4 w-4 text-foreground/80" />}
      </span>
      <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
    </button>
  );

  const gradient: Extract<Background, { type: 'gradient' }> =
    bg.type === 'gradient' ? bg : { type: 'gradient', from: bg.type === 'tint' ? bg.color : '#8b5cf6', to: '#0ea5e9', angle: 135 };

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap gap-3">
        {BACKGROUND_PRESETS.map((p) => tile(p.id, t(p.label), backgroundSwatch(p.value), same(p.value, bg), () => save({ background: p.value })))}
        {tile('custom-color', t('Custom color'), bg.type === 'tint' && !isPreset ? bg.color : RAINBOW, bg.type === 'tint' && !isPreset, () =>
          save({ background: { type: 'tint', color: bg.type === 'tint' ? bg.color : bg.type === 'gradient' ? bg.from : '#6366f1' } })
        )}
        {tile('custom-gradient', t('Custom gradient'), backgroundSwatch(gradient), bg.type === 'gradient' && !isPreset, () =>
          save({ background: gradient })
        )}
      </div>

      {bg.type === 'tint' && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-muted/60 p-3">
          <ColorInput label={t('Background color')} value={bg.color} onChange={(hex) => live({ background: { type: 'tint', color: hex } })} />
          <p className="text-xs text-muted-foreground">{t('Pick any color: the app keeps a soft shade of it so text stays readable.')}</p>
        </div>
      )}

      {bg.type === 'gradient' && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-muted/60 p-3">
          <ColorInput label={t('First color')} value={bg.from} onChange={(hex) => live({ background: { ...bg, from: hex } })} />
          <button
            type="button"
            title={t('Swap colors')}
            aria-label={t('Swap colors')}
            onClick={() => save({ background: { ...bg, from: bg.to, to: bg.from } }, true)}
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>
          <ColorInput label={t('Second color')} value={bg.to} onChange={(hex) => live({ background: { ...bg, to: hex } })} />
          <label className="flex min-w-[180px] flex-1 items-center gap-3 text-xs font-medium">
            {t('Direction')}
            <input
              type="range"
              min={0}
              max={360}
              step={15}
              value={bg.angle}
              onChange={(e) => live({ background: { ...bg, angle: Number(e.target.value) } })}
              className="flex-1 accent-[hsl(var(--primary))]"
            />
            <span className="w-9 text-right tabular-nums text-muted-foreground">{bg.angle}°</span>
          </label>
        </div>
      )}
    </div>
  );
}
