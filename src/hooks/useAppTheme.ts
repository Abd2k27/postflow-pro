import { useEffect, useLayoutEffect } from 'react';
import { usePreferences, useSavePreferences } from '@/hooks/useWorkspace';
import { applyTheme, clearTheme, storedTheme, type ThemeChoice } from '@/lib/theme';

/** The theme chosen on the account (falls back to this device's last choice). */
export function useThemeChoice(): ThemeChoice {
  const { prefs } = usePreferences();
  const stored = storedTheme();
  return { mode: prefs.theme ?? stored.mode, accent: prefs.accent ?? stored.accent };
}

export function useSetTheme() {
  const save = useSavePreferences();
  const current = useThemeChoice();
  return (patch: Partial<ThemeChoice>) => {
    const next = { ...current, ...patch };
    applyTheme(next);
    return save.mutateAsync({ theme: next.mode, accent: next.accent });
  };
}

/** Applies the theme while the signed-in app is mounted. */
export function useApplyAppTheme() {
  const choice = useThemeChoice();
  useLayoutEffect(() => {
    applyTheme(choice);
    return clearTheme;
  }, [choice.mode, choice.accent]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (choice.mode !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme(choice);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [choice.mode, choice.accent]); // eslint-disable-line react-hooks/exhaustive-deps
}
