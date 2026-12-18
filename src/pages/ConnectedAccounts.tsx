import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { DashboardLayout } from '@/components/DashboardLayout';
import { Skeleton } from '@/components/ui/skeleton';
import { ConnectionModeSelector } from '@/components/ConnectionModeSelector';
import { ReminderChannels } from '@/components/ReminderChannels';
import { PLATFORM_CONFIG, Platform } from '@/types/post';
import { useAccounts } from '@/hooks/useAccounts';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { PlatformIcons, PLATFORM_TILE, LIVE_PLATFORMS, UPCOMING_PLATFORMS } from '@/components/PlatformIcon';
import { cn } from '@/lib/utils';
import { useOAuthErrorToast } from '@/hooks/useOAuthErrorToast';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';
import { useCurrentWorkspace } from '@/contexts/WorkspaceContext';
import { useProfile } from '@/hooks/useProfile';
import { planName } from '@/lib/plans';
import { handle } from '@/lib/channels';
import type { SocialAccount } from '@/types/post';


export default function ConnectedAccounts() {
  const { t } = useTranslation();
  useOAuthErrorToast();
  const { data: accounts, isLoading } = useAccounts();
  const queryClient = useQueryClient();
  const wsId = useWorkspaceId();
  const { can } = useCurrentWorkspace();
  const { data: profile } = useProfile();
  const connected = (accounts ?? []).filter((a) => a.connected);
  const limit = profile?.accountLimit ?? 3;
  const canAdd = connected.length < limit;
  const limitReason = t('Your plan ({{plan}}) allows {{count}} connected accounts. Disconnect one to add another.', {
    plan: planName(profile?.plan),
    count: limit,
  });

  const handleConnect = async (platform: Platform, kind?: 'pages') => {
    try {
      const { data, error } = await supabase.functions.invoke(`connect-${platform}`, { body: { workspace_id: wsId, kind } });
      if (error) throw error;
      if (data?.url) {
        window.location.href = data.url;
      }
    } catch {
      toast.error(t('Failed to connect {{platform}}', { platform: PLATFORM_CONFIG[platform].label }));
      return;
    }
  };

  // LinkedIn and YouTube show up once their app is configured on the server; until then "coming soon".
  const { data: linkedin } = useQuery({
    queryKey: ['linkedin-options'],
    queryFn: async () => {
      const { data } = await supabase.functions.invoke('connect-linkedin', { body: { info: true } });
      return (data ?? {}) as { profile?: boolean; pages?: boolean };
    },
    staleTime: 1000 * 60 * 10,
  });
  const { data: youtube } = useQuery({
    queryKey: ['youtube-options'],
    queryFn: async () => {
      const { data } = await supabase.functions.invoke('connect-youtube', { body: { info: true } });
      return (data ?? {}) as { enabled?: boolean };
    },
    staleTime: 1000 * 60 * 10,
  });
  const configured: Partial<Record<Platform, boolean>> = { linkedin: linkedin?.profile, youtube: youtube?.enabled };
  const isLive = (p: Platform) => !(p in configured) || Boolean(configured[p]) || connected.some((a) => a.platform === p);
  const livePlatforms = LIVE_PLATFORMS.filter(isLive);
  const upcomingPlatforms = [...UPCOMING_PLATFORMS, ...LIVE_PLATFORMS.filter((p) => !isLive(p))];

  const handleDisconnect = async (account: SocialAccount) => {
    const label = handle(account.username) || PLATFORM_CONFIG[account.platform].label;
    try {
      const { error } = await supabase.functions.invoke('disconnect-account', {
        body: { account_id: account.id },
      });
      if (error) throw error;
      toast.success(t('Disconnected {{platform}}', { platform: label }));
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
    } catch {
      toast.error(t('Failed to disconnect {{platform}}', { platform: label }));
    }
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-4xl space-y-8">
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl lg:text-3xl">{t('Channels')}</h1>
          <p className="mt-1 text-sm text-muted-foreground sm:text-base">
            {can.manageChannels
              ? t('Connect the accounts PostFlow Pro will publish to.')
              : t('Only the owner and admins of this workspace can connect or disconnect channels.')}
          </p>
          {!isLoading && (
            <div className="mt-4 flex max-w-sm items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className={cn('h-full rounded-full', canAdd ? 'bg-primary' : 'bg-warning')}
                  style={{ width: `${Math.min(100, (connected.length / limit) * 100)}%` }}
                />
              </div>
              <span className="shrink-0 text-xs font-medium text-muted-foreground">
                {t('{{used}}/{{limit}} accounts · {{plan}}', { used: connected.length, limit, plan: planName(profile?.plan) })}
              </span>
            </div>
          )}
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          {isLoading
            ? livePlatforms.map((p) => <Skeleton key={p} className="h-40 w-full rounded-xl" />)
            : livePlatforms.map((platform) => (
                <ConnectionModeSelector
                  key={platform}
                  platform={platform}
                  accounts={connected.filter((a) => a.platform === platform && a.connectionMode !== 'reminder')}
                  onConnect={handleConnect}
                  onDisconnect={handleDisconnect}
                  canManage={can.manageChannels}
                  canAdd={canAdd}
                  limitReason={limitReason}
                  secondary={
                    platform === 'linkedin' && linkedin?.pages
                      ? { label: t('Add a company Page'), onClick: () => handleConnect('linkedin', 'pages') }
                      : undefined
                  }
                />
              ))}
        </div>

        {!isLoading && (
          <ReminderChannels
            accounts={connected.filter((a) => a.connectionMode === 'reminder')}
            onDisconnect={handleDisconnect}
            canManage={can.manageChannels}
            canAdd={canAdd}
            limitReason={limitReason}
          />
        )}

        <div>
          <h2 className="text-sm font-medium text-muted-foreground">{t('Coming soon')}</h2>
          <div className="mt-3 flex flex-wrap gap-3">
            {upcomingPlatforms.map((platform) => {
              const Icon = PlatformIcons[platform];
              return (
                <div
                  key={platform}
                  className="flex items-center gap-2.5 rounded-xl border border-dashed border-border px-3 py-2 text-sm text-muted-foreground"
                >
                  <span className={cn('flex h-7 w-7 items-center justify-center rounded-lg opacity-70', PLATFORM_TILE[platform])}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  {PLATFORM_CONFIG[platform].label}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-xl bg-muted/60 p-4 text-sm">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
          <p className="text-muted-foreground">
            {t("Connections use each platform's official OAuth sign-in. PostFlow Pro never sees your passwords, and you can disconnect at any time — access is revoked immediately.")}
          </p>
        </div>
      </div>
    </DashboardLayout>
  );
}
