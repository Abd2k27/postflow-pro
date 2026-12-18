import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';
import { Languages, LogOut, Palette, Settings, Users } from 'lucide-react';
import { useApplyAppTheme, useSetTheme, useThemeChoice } from '@/hooks/useAppTheme';
import { THEME_MODES } from '@/components/ThemePicker';
import { useCurrentWorkspace } from '@/contexts/WorkspaceContext';
import { LANGUAGES, setLanguage, type Language } from '@/i18n';
import { usePreferences, useSavePreferences } from '@/hooks/useWorkspace';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useProfile } from '@/hooks/useProfile';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

function initials(name?: string) {
  if (!name) return '?';
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { data: profile } = useProfile();
  const name = profile?.displayName || user?.email || '';
  const { t, i18n } = useTranslation();
  const savePrefs = useSavePreferences();
  const { workspaces, workspaceId, current, switchWorkspace } = useCurrentWorkspace();
  const inTeamWorkspace = !!current && !current.isOwner;
  const pickWorkspace = (ownerId: string) => {
    switchWorkspace(ownerId);
    navigate('/dashboard');
  };
  const switchLanguage = (lang: Language) => {
    setLanguage(lang);
    savePrefs.mutate({ language: lang });
  };

  useApplyAppTheme();
  const theme = useThemeChoice();
  const setTheme = useSetTheme();

  // Apply the language saved on the account once per session (e.g. on a new device).
  const { prefs } = usePreferences();
  const synced = useRef(false);
  useEffect(() => {
    if (synced.current || !prefs.language) return;
    synced.current = true;
    if (prefs.language !== i18n.resolvedLanguage) setLanguage(prefs.language);
  }, [prefs.language, i18n.resolvedLanguage]);

  return (
    <SidebarProvider>
      <div className="app-shell flex min-h-screen w-full bg-background">
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="app-header sticky top-0 z-20 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between gap-2 border-b border-border/70 bg-background/80 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-background/70 sm:px-4">
            <div className="flex min-w-0 items-center gap-3">
              <SidebarTrigger className="h-11 w-11 shrink-0 text-muted-foreground md:h-7 md:w-7" />
              {inTeamWorkspace && (
                <button
                  onClick={() => navigate('/settings?section=team')}
                  className="flex min-h-9 min-w-0 items-center gap-1.5 rounded-full bg-pastel-lilac px-3 py-1 text-xs font-semibold"
                >
                  <Users className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{t('{{name}}’s workspace', { name: current.name })}</span>
                </button>
              )}
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger className="flex min-h-11 shrink-0 items-center gap-2 rounded-full p-1 text-sm sm:min-h-0 sm:pr-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent sm:h-7 sm:w-7 text-xs font-semibold text-accent-foreground">
                  {initials(profile?.displayName || user?.email)}
                </span>
                <span className="hidden max-w-[160px] truncate font-medium sm:inline">{name}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate font-normal text-muted-foreground">
                  {user?.email}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate('/settings')}>
                  <Settings className="mr-2 h-4 w-4" /> {t('Settings')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate('/settings?section=team')}>
                  <Users className="mr-2 h-4 w-4" /> {t('Team')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {workspaces.length > 1 && (
                  <>
                    <DropdownMenuLabel className="text-xs font-semibold text-muted-foreground">{t('Workspaces')}</DropdownMenuLabel>
                    {workspaces.map((w) => (
                      <DropdownMenuItem key={w.ownerId} onClick={() => pickWorkspace(w.ownerId)} className="justify-between gap-2">
                        <span className="truncate">{w.isOwner ? t('My workspace') : t('{{name}}’s workspace', { name: w.name })}</span>
                        {w.ownerId === workspaceId && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />}
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuLabel className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                  <Languages className="h-3.5 w-3.5" /> {t('Language')}
                </DropdownMenuLabel>
                {LANGUAGES.map((l) => (
                  <DropdownMenuItem key={l.id} onClick={() => switchLanguage(l.id)} className="justify-between">
                    {l.label}
                    {i18n.language === l.id && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                  <Palette className="h-3.5 w-3.5" /> {t('Appearance')}
                </DropdownMenuLabel>
                {THEME_MODES.map((m) => (
                  <DropdownMenuItem key={m.id} onClick={() => setTheme({ mode: m.id }).catch(() => undefined)} className="justify-between">
                    <span className="flex items-center gap-2">
                      <m.icon className="h-4 w-4" /> {t(m.label)}
                    </span>
                    {theme.mode === m.id && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => signOut()}>
                  <LogOut className="mr-2 h-4 w-4" /> {t('Sign out')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </header>
          <main className="min-w-0 flex-1 pb-[max(2rem,calc(env(safe-area-inset-bottom)+1.5rem))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-5 sm:px-8 sm:py-8">
            <div className="animate-fade-up">{children}</div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
