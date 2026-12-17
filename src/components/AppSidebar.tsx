import { useTranslation } from 'react-i18next';
import { Home, CalendarDays, Image, Settings, Plus, Lightbulb, MessagesSquare, X, BarChart3, Repeat, BellRing } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink } from '@/components/NavLink';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { useProfile } from '@/hooks/useProfile';
import { useStats } from '@/hooks/useStats';
import { useAccounts } from '@/hooks/useAccounts';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { PLATFORM_CONFIG } from '@/types/post';
import { cn } from '@/lib/utils';
import { useComposer } from '@/components/composer/ComposerContext';
import { planName } from '@/lib/plans';
import { channelLabel } from '@/lib/channels';
import { useAwaitingPosts } from '@/hooks/useReminders';

const navItems = [
  { title: 'Home', url: '/dashboard', icon: Home },
  { title: 'Create', url: '/create', icon: Lightbulb },
  { title: 'Publish', url: '/history', icon: CalendarDays },
  { title: 'Autolists', url: '/autolists', icon: Repeat },
  { title: 'Community', url: '/community', icon: MessagesSquare },
  { title: 'Insights', url: '/insights', icon: BarChart3 },
  { title: 'Media', url: '/media', icon: Image },
];

const itemClass =
  'gap-3 rounded-xl px-3 py-2 text-sm font-medium max-md:h-11 text-sidebar-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground';
const activeClass = '!bg-card !text-foreground shadow-soft';

export function AppSidebar() {
  const { state, isMobile, setOpenMobile } = useSidebar();
  // The phone drawer always shows labels, whatever the desktop sidebar's collapsed state
  const collapsed = state === 'collapsed' && !isMobile;
  const { pathname, search } = useLocation();
  // Close the phone drawer once a link has been followed
  useEffect(() => {
    setOpenMobile(false);
  }, [pathname, search, setOpenMobile]);
  const navigate = useNavigate();
  const { openComposer } = useComposer();
  const { t } = useTranslation();
  const { data: profile } = useProfile();
  const { data: stats } = useStats();
  const { data: accounts } = useAccounts();
  const connected = accounts?.filter((a) => a.connected) ?? [];
  const awaiting = useAwaitingPosts().length;
  const hasReminders = connected.some((a) => a.connectionMode === 'reminder');
  // Onboarding progress counts networks (Facebook, Instagram, TikTok), not accounts
  const networks = new Set(connected.map((a) => a.platform)).size;
  const [hideProgress, setHideProgress] = useState(() => localStorage.getItem('pf:hide-channel-progress') === '1');
  const showProgress = !collapsed && !hideProgress && accounts !== undefined && networks < 3;

  const plan = profile?.plan ?? 'free';
  const postLimit = profile?.postLimit ?? 10;
  const totalPosts = stats?.totalPosts ?? 0;
  const pct = postLimit > 0 ? Math.min((totalPosts / postLimit) * 100, 100) : 0;

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border">
      <SidebarHeader className="gap-4 p-4 max-md:pt-[max(1rem,env(safe-area-inset-top))]">
        <Link to="/dashboard" className="flex items-center gap-2.5">
          <img src="/Postflow_Pro.png" alt="PostFlow Pro" className="h-8 w-8 shrink-0 rounded-lg object-cover" />
          {!collapsed && <span className="text-[15px] font-bold tracking-tight">PostFlow Pro</span>}
        </Link>
        {collapsed ? (
          <Button size="icon" className="h-8 w-8" onClick={() => openComposer()} title={t('New post')}>
            <Plus className="h-4 w-4" />
          </Button>
        ) : (
          <Button className="w-full max-md:h-11" onClick={() => openComposer()}>
            <Plus className="h-4 w-4" /> {t('New post')}
          </Button>
        )}
      </SidebarHeader>

      <SidebarContent className="px-1">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {navItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild tooltip={t(item.title)}>
                    <NavLink to={item.url} className={itemClass} activeClassName={activeClass}>
                      <item.icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span>{t(item.title)}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              {(hasReminders || awaiting > 0) && (
                <SidebarMenuItem>
                  <SidebarMenuButton asChild tooltip={t('To publish')}>
                    <NavLink to="/to-publish" className={itemClass} activeClassName={activeClass}>
                      <span className="relative shrink-0">
                        <BellRing className="h-4 w-4" />
                        {collapsed && awaiting > 0 && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-destructive" />}
                      </span>
                      {!collapsed && <span className="flex-1">{t('To publish')}</span>}
                      {!collapsed && awaiting > 0 && (
                        <span className="rounded-full bg-destructive px-1.5 py-0.5 text-[10px] font-bold leading-none text-destructive-foreground">
                          {awaiting}
                        </span>
                      )}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          {!collapsed && (
            <SidebarGroupLabel className="px-3 text-xs font-semibold text-muted-foreground">
              {t('Channels')} · {connected.length}
            </SidebarGroupLabel>
          )}
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {connected.map((account) => {
                const Icon = PlatformIcons[account.platform];
                return (
                  <SidebarMenuItem key={account.id}>
                    <SidebarMenuButton asChild tooltip={channelLabel(account)}>
                      <NavLink to="/accounts" className={itemClass} activeClassName="">
                        <span className="relative h-6 w-6 shrink-0">
                          {account.avatarUrl ? (
                            <img src={account.avatarUrl} alt="" className="h-6 w-6 rounded-full object-cover" />
                          ) : (
                            <span className={cn('flex h-6 w-6 items-center justify-center rounded-full', PLATFORM_TILE[account.platform])}>
                              <Icon className="h-3 w-3" />
                            </span>
                          )}
                          {account.avatarUrl && (
                            <span className={cn('absolute -bottom-0.5 -right-0.5 flex h-3 w-3 items-center justify-center rounded-full ring-1 ring-sidebar', PLATFORM_TILE[account.platform])}>
                              <Icon className="h-[7px] w-[7px]" />
                            </span>
                          )}
                        </span>
                        {!collapsed && (
                          <span className="truncate">{account.username || PLATFORM_CONFIG[account.platform].label}</span>
                        )}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip={t('Connect channels')}>
                  <NavLink to="/accounts" className={cn(itemClass, 'text-muted-foreground')} activeClassName={activeClass}>
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-dashed border-muted-foreground/40">
                      <Plus className="h-3 w-3" />
                    </span>
                    {!collapsed && <span>{connected.length ? t('Manage channels') : t('Connect a channel')}</span>}
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="gap-2 p-4 max-md:pb-[max(1rem,env(safe-area-inset-bottom))]">
        {showProgress && (
          <div className="relative rounded-2xl border border-sidebar-border bg-card p-3">
            <button
              onClick={() => {
                localStorage.setItem('pf:hide-channel-progress', '1');
                setHideProgress(true);
              }}
              className="absolute right-2 top-2 rounded-full p-1 text-muted-foreground hover:bg-muted"
              aria-label={t('Dismiss')}
            >
              <X className="h-3 w-3" />
            </button>
            <p className="text-xs font-semibold">{t('{{count}}/3 channels connected', { count: networks })}</p>
            <div className="mt-2 grid grid-cols-3 gap-1">
              {[0, 1, 2].map((i) => (
                <span key={i} className={cn('h-1.5 rounded-full', i < networks ? 'bg-success' : 'bg-muted')} />
              ))}
            </div>
            <Link to="/accounts" className="mt-2 inline-block text-xs font-semibold text-primary hover:underline">
              {t('Connect Facebook, Instagram & TikTok')}
            </Link>
          </div>
        )}
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip={t('Settings')}>
              <NavLink to="/settings" className={itemClass} activeClassName={activeClass}>
                <Settings className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{t('Settings')}</span>}
              </NavLink>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        {!collapsed && (
          <div className="rounded-2xl bg-pastel-sky/60 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">{t('Plan: {{plan}}', { plan: planName(plan) })}</span>
              <span className="text-muted-foreground">{t('{{used}}/{{limit}} posts', { used: totalPosts, limit: postLimit })}</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-card">
              <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
