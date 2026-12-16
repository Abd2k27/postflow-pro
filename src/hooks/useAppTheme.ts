import { useEffect, useLayoutEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { DEFAULT_PREFERENCES, usePreferences, useSavePreferences, type Preferences } from '@/hooks/useWorkspace';
import { applyTheme, clearTheme, sanitizeTheme, storedTheme, type ThemeChoice } from '@/lib/theme';

/** The theme chosen on the account (falls back to this device's last choice). */
export function useThemeChoice(): ThemeChoice {
  const { prefs } = usePreferences();
  const stored = storedTheme();
  return sanitizeTheme({
    mode: prefs.theme ?? stored.mode,
    accent: prefs.accent ?? stored.accent,
    background: prefs.background ?? stored.background,
  });
}

/** Applies a change at once and saves it on the account. */
export function useSetTheme() {
  const save = useSavePreferences();
  const current = useThemeChoice();
  return (patch: Partial<ThemeChoice>) => {
    const next = sanitizeTheme({ ...current, ...patch });
    applyTheme(next);
    return save.mutateAsync({ theme: next.mode, accent: next.accent, background: next.background });
  };
}

/** Shows a theme everywhere at once without saving it yet (while dragging a color picker). */
export function usePreviewTheme() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return (next: ThemeChoice) => {
    applyTheme(next);
    qc.setQueryData<Preferences>(['preferences', user?.id], (p) => ({
      ...DEFAULT_PREFERENCES,
      ...p,
      theme: next.mode,
      accent: next.accent,
      background: next.background,
    }));
  };
}

/** Applies the theme while the signed-in app is mounted. */
export function useApplyAppTheme() {
  const choice = useThemeChoice();
  const key = JSON.stringify(choice);
  useLayoutEffect(() => {
    applyTheme(choice);
    return clearTheme;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (choice.mode !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme(choice);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
