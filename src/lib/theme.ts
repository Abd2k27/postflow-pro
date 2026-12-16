// App theme, applied to <html> while the signed-in app is shown (public pages such as the landing
// page and Link in bio keep their own look):
// - mode: light / dark / same as device;
// - accent: a preset or any custom color (buttons, links, highlights);
// - background: neutral, a tint of any color, or a gradient of two colors.
// Surfaces are derived from the chosen colors with fixed lightness, so text stays readable.
export type ThemeMode = 'light' | 'dark' | 'system';
export type AccentPreset = 'blue' | 'violet' | 'pink' | 'orange' | 'green' | 'teal' | 'graphite';
/** A preset id, or a custom "#rrggbb" color. */
export type AccentId = AccentPreset | `#${string}`;

export type Background =
  | { type: 'default' }
  | { type: 'tint'; color: string }
  | { type: 'gradient'; from: string; to: string; angle: number };

interface Tone {
  primary: string;
  onPrimary: string;
  soft: string;
  onSoft: string;
}

export const ACCENTS: { id: AccentPreset; label: string; light: Tone; dark: Tone }[] = [
  {
    id: 'blue',
    label: 'Blue',
    light: { primary: '228 96% 58%', onPrimary: '0 0% 100%', soft: '228 100% 97%', onSoft: '228 80% 48%' },
    dark: { primary: '228 96% 64%', onPrimary: '0 0% 100%', soft: '228 40% 16%', onSoft: '228 96% 78%' },
  },
  {
    id: 'violet',
    label: 'Violet',
    light: { primary: '262 83% 58%', onPrimary: '0 0% 100%', soft: '262 100% 97%', onSoft: '262 70% 48%' },
    dark: { primary: '262 83% 68%', onPrimary: '0 0% 100%', soft: '262 35% 18%', onSoft: '262 90% 82%' },
  },
  {
    id: 'pink',
    label: 'Pink',
    light: { primary: '330 81% 54%', onPrimary: '0 0% 100%', soft: '330 100% 97%', onSoft: '330 70% 44%' },
    dark: { primary: '330 81% 64%', onPrimary: '0 0% 100%', soft: '330 35% 17%', onSoft: '330 90% 82%' },
  },
  {
    id: 'orange',
    label: 'Orange',
    light: { primary: '20 90% 50%', onPrimary: '0 0% 100%', soft: '24 100% 96%', onSoft: '20 85% 40%' },
    dark: { primary: '22 92% 58%', onPrimary: '0 0% 100%', soft: '22 40% 16%', onSoft: '24 95% 76%' },
  },
  {
    id: 'green',
    label: 'Green',
    light: { primary: '152 69% 34%', onPrimary: '0 0% 100%', soft: '150 60% 95%', onSoft: '152 70% 28%' },
    dark: { primary: '152 60% 45%', onPrimary: '0 0% 100%', soft: '152 35% 14%', onSoft: '150 60% 72%' },
  },
  {
    id: 'teal',
    label: 'Teal',
    light: { primary: '185 80% 33%', onPrimary: '0 0% 100%', soft: '185 70% 95%', onSoft: '185 80% 26%' },
    dark: { primary: '185 70% 45%', onPrimary: '0 0% 100%', soft: '185 35% 14%', onSoft: '185 70% 72%' },
  },
  {
    id: 'graphite',
    label: 'Graphite',
    light: { primary: '222 22% 16%', onPrimary: '0 0% 100%', soft: '220 14% 94%', onSoft: '222 22% 20%' },
    dark: { primary: '220 14% 92%', onPrimary: '222 22% 10%', soft: '220 10% 18%', onSoft: '220 14% 90%' },
  },
];

export const BACKGROUND_PRESETS: { id: string; label: string; value: Background }[] = [
  { id: 'default', label: 'Neutral', value: { type: 'default' } },
  { id: 'lavender', label: 'Lavender', value: { type: 'tint', color: '#8b5cf6' } },
  { id: 'sky', label: 'Sky', value: { type: 'tint', color: '#0ea5e9' } },
  { id: 'mint', label: 'Mint', value: { type: 'tint', color: '#10b981' } },
  { id: 'rose', label: 'Rose', value: { type: 'tint', color: '#f43f5e' } },
  { id: 'sunset', label: 'Sunset', value: { type: 'gradient', from: '#f97316', to: '#ec4899', angle: 135 } },
  { id: 'ocean', label: 'Ocean', value: { type: 'gradient', from: '#0ea5e9', to: '#8b5cf6', angle: 135 } },
  { id: 'aurora', label: 'Aurora', value: { type: 'gradient', from: '#10b981', to: '#0ea5e9', angle: 160 } },
  { id: 'candy', label: 'Candy', value: { type: 'gradient', from: '#ec4899', to: '#8b5cf6', angle: 120 } },
];

// ---- color math ----

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (v: unknown): v is string => typeof v === 'string' && HEX.test(v);

/** "#rrggbb" → [hue 0-360, saturation 0-100, lightness 0-100] */
export function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, Math.round(l * 100)];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round(h * 60), Math.round(s * 100), Math.round(l * 100)];
}

const hsl = (h: number, s: number, l: number) => `${h} ${Math.round(s)}% ${Math.round(l)}%`;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Tone for a custom accent: lightness kept in a readable range, text color picked for contrast. */
function customTone(hex: string, dark: boolean): Tone {
  const [h, s, l] = hexToHsl(hex);
  const pl = dark ? clamp(l, 55, 75) : clamp(l, 30, 55);
  // Relative brightness of the button color decides white or dark text on it.
  const bright = pl > 62 || (pl > 50 && h >= 40 && h <= 190 && s > 40);
  return {
    primary: hsl(h, s, pl),
    onPrimary: bright ? '222 22% 10%' : '0 0% 100%',
    soft: dark ? hsl(h, Math.min(s, 40), 17) : hsl(h, Math.min(s, 100), 96),
    onSoft: dark ? hsl(h, Math.min(s, 90), 80) : hsl(h, Math.min(s, 80), 40),
  };
}

/** Surface colors derived from a color, readable in the given mode. */
function surfaces(hex: string, dark: boolean): Record<string, string> {
  const [h, s0] = hexToHsl(hex);
  const s = (cap: number) => Math.min(s0, cap);
  if (dark) {
    return {
      '--background': hsl(h, s(30), 8),
      '--card': hsl(h, s(25), 11),
      '--popover': hsl(h, s(25), 11),
      '--muted': hsl(h, s(20), 14),
      '--secondary': hsl(h, s(20), 16),
      '--border': hsl(h, s(20), 18),
      '--input': hsl(h, s(20), 18),
      '--sidebar-background': hsl(h, s(32), 6),
      '--sidebar-border': hsl(h, s(20), 13),
    };
  }
  return {
    '--background': hsl(h, s(55), 97),
    '--card': hsl(h, s(60), 99.5),
    '--popover': hsl(h, s(60), 99.5),
    '--muted': hsl(h, s(35), 93),
    '--secondary': hsl(h, s(35), 93),
    '--border': hsl(h, s(25), 87),
    '--input': hsl(h, s(20), 84),
    '--sidebar-background': hsl(h, s(55), 97),
    '--sidebar-border': hsl(h, s(25), 87),
  };
}

function gradientCss(bg: Extract<Background, { type: 'gradient' }>, dark: boolean) {
  const stop = (hex: string) => {
    const [h, s] = hexToHsl(hex);
    return dark ? `hsl(${hsl(h, Math.min(s, 60), 18)})` : `hsl(${hsl(h, Math.min(s, 85), 88)})`;
  };
  return `linear-gradient(${bg.angle}deg, ${stop(bg.from)}, ${stop(bg.to)})`;
}

// ---- persistence and application ----

const STORAGE_KEY = 'postflow-theme';
const ACCENT_VARS = [
  '--primary', '--ring', '--brand', '--sidebar-primary', '--sidebar-ring',
  '--primary-foreground', '--brand-foreground', '--sidebar-primary-foreground',
  '--accent', '--sidebar-accent', '--accent-foreground', '--sidebar-accent-foreground',
];
const SURFACE_VARS = Object.keys(surfaces('#000000', false));

export interface ThemeChoice {
  mode: ThemeMode;
  accent: AccentId;
  background: Background;
}

export const DEFAULT_THEME: ThemeChoice = { mode: 'light', accent: 'blue', background: { type: 'default' } };

/** Ignore malformed values (old devices, hand-edited storage). */
export function sanitizeTheme(t: Partial<ThemeChoice>): ThemeChoice {
  const mode = t.mode === 'dark' || t.mode === 'system' ? t.mode : 'light';
  const accent = ACCENTS.some((a) => a.id === t.accent) || isHex(t.accent) ? (t.accent as AccentId) : 'blue';
  const b = t.background as Background | undefined;
  const background: Background =
    b?.type === 'tint' && isHex(b.color)
      ? b
      : b?.type === 'gradient' && isHex(b.from) && isHex(b.to)
        ? { ...b, angle: clamp(Number(b.angle) || 135, 0, 360) }
        : { type: 'default' };
  return { mode, accent, background };
}

/** Last theme used on this device, so it shows before the account preferences load. */
export function storedTheme(): ThemeChoice {
  try {
    return sanitizeTheme(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}'));
  } catch {
    return DEFAULT_THEME;
  }
}

export const systemPrefersDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;

export function applyTheme(choice: ThemeChoice) {
  const { mode, accent, background } = sanitizeTheme(choice);
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ mode, accent, background }));
  const root = document.documentElement;
  const dark = mode === 'dark' || (mode === 'system' && systemPrefersDark());
  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
  const set = (names: string[], value: string) => names.forEach((n) => root.style.setProperty(n, value));
  const unset = (names: string[]) => names.forEach((n) => root.style.removeProperty(n));

  // Accent
  if (accent === 'blue') {
    unset(ACCENT_VARS);
  } else {
    const preset = ACCENTS.find((a) => a.id === accent);
    const tone = preset ? (dark ? preset.dark : preset.light) : customTone(accent, dark);
    set(['--primary', '--ring', '--brand', '--sidebar-primary', '--sidebar-ring'], tone.primary);
    set(['--primary-foreground', '--brand-foreground', '--sidebar-primary-foreground'], tone.onPrimary);
    set(['--accent'], tone.soft);
    set(['--accent-foreground'], tone.onSoft);
    if (dark) {
      unset(['--sidebar-accent', '--sidebar-accent-foreground']);
    } else {
      set(['--sidebar-accent'], tone.soft);
      set(['--sidebar-accent-foreground'], tone.onSoft);
    }
  }

  // Background
  if (background.type === 'default') {
    unset(SURFACE_VARS);
  } else {
    const base = background.type === 'tint' ? background.color : background.from;
    Object.entries(surfaces(base, dark)).forEach(([k, v]) => root.style.setProperty(k, v));
  }
  if (background.type === 'gradient') {
    root.classList.add('has-gradient');
    root.style.setProperty('--app-gradient', gradientCss(background, dark));
  } else {
    root.classList.remove('has-gradient');
    root.style.removeProperty('--app-gradient');
  }
}

/** Back to the default look (public pages). */
export function clearTheme() {
  const root = document.documentElement;
  root.classList.remove('dark', 'has-gradient');
  root.style.colorScheme = '';
  [...ACCENT_VARS, ...SURFACE_VARS, '--app-gradient'].forEach((v) => root.style.removeProperty(v));
}

/** CSS background for a small preview swatch of a background choice. */
export function backgroundSwatch(bg: Background): string {
  if (bg.type === 'default') return 'hsl(40 33% 96%)';
  if (bg.type === 'tint') return bg.color;
  return `linear-gradient(${bg.angle}deg, ${bg.from}, ${bg.to})`;
}
