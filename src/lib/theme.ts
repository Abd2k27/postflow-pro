// App theme: light / dark / system mode and an accent color, applied to <html> while the
// signed-in app is shown (public pages such as the landing page and Link in bio stay as designed).
export type ThemeMode = 'light' | 'dark' | 'system';
export type AccentId = 'blue' | 'violet' | 'pink' | 'orange' | 'green' | 'teal' | 'graphite';

interface Tone {
  primary: string;
  onPrimary: string;
  soft: string;
  onSoft: string;
}

export const ACCENTS: { id: AccentId; label: string; light: Tone; dark: Tone }[] = [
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

const STORAGE_KEY = 'postflow-theme';
const VARS = [
  '--primary', '--ring', '--brand', '--sidebar-primary', '--sidebar-ring',
  '--primary-foreground', '--brand-foreground', '--sidebar-primary-foreground',
  '--accent', '--sidebar-accent', '--accent-foreground', '--sidebar-accent-foreground',
];

export interface ThemeChoice {
  mode: ThemeMode;
  accent: AccentId;
}

export const DEFAULT_THEME: ThemeChoice = { mode: 'light', accent: 'blue' };

/** Last theme used on this device, so it shows before the account preferences load. */
export function storedTheme(): ThemeChoice {
  try {
    return { ...DEFAULT_THEME, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') };
  } catch {
    return DEFAULT_THEME;
  }
}

export const systemPrefersDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;

export function applyTheme({ mode, accent }: ThemeChoice) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ mode, accent }));
  const root = document.documentElement;
  const dark = mode === 'dark' || (mode === 'system' && systemPrefersDark());
  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
  const def = ACCENTS.find((a) => a.id === accent) ?? ACCENTS[0];
  if (def.id === 'blue') {
    VARS.forEach((v) => root.style.removeProperty(v));
    return;
  }
  const tone = dark ? def.dark : def.light;
  const set = (names: string[], value: string) => names.forEach((n) => root.style.setProperty(n, value));
  set(['--primary', '--ring', '--brand', '--sidebar-primary', '--sidebar-ring'], tone.primary);
  set(['--primary-foreground', '--brand-foreground', '--sidebar-primary-foreground'], tone.onPrimary);
  set(['--accent'], tone.soft);
  set(['--accent-foreground'], tone.onSoft);
  if (dark) {
    ['--sidebar-accent', '--sidebar-accent-foreground'].forEach((v) => root.style.removeProperty(v));
  } else {
    set(['--sidebar-accent'], tone.soft);
    set(['--sidebar-accent-foreground'], tone.onSoft);
  }
}

/** Back to the default look (public pages). */
export function clearTheme() {
  const root = document.documentElement;
  root.classList.remove('dark');
  root.style.colorScheme = '';
  VARS.forEach((v) => root.style.removeProperty(v));
}
