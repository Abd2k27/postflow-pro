import { useTranslation } from 'react-i18next';
import { DashboardLayout } from '@/components/DashboardLayout';
import { Skeleton } from '@/components/ui/skeleton';
import { ConnectionModeSelector } from '@/components/ConnectionModeSelector';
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


export default function ConnectedAccounts() {
  const { t } = useTranslation();
  useOAuthErrorToast();
  const { data: accounts, isLoading } = useAccounts();
  const queryClient = useQueryClient();
  const wsId = useWorkspaceId();
  const { can } = useCurrentWorkspace();

  const handleConnect = async (platform: Platform) => {
    try {
      const { data, error } = await supabase.functions.invoke(`connect-${platform}`, { body: { workspace_id: wsId } });
      if (error) throw error;
      if (data?.url) {
        window.location.href = data.url;
      }
    } catch {
      toast.error(t('Failed to connect {{platform}}', { platform: PLATFORM_CONFIG[platform].label }));
    }
  };

  const handleDisconnect = async (accountId: string, platform: Platform) => {
    try {
      const { error } = await supabase.functions.invoke('disconnect-account', {
        body: { account_id: accountId },
      });
      if (error) throw error;
      toast.success(t('Disconnected {{platform}}', { platform: PLATFORM_CONFIG[platform].label }));
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
    } catch {
      toast.error(t('Failed to disconnect {{platform}}', { platform: PLATFORM_CONFIG[platform].label }));
    }
  };

  const getAccount = (platform: Platform) =>
    accounts?.find((a) => a.platform === platform);

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-4xl space-y-8">
        <div>
          <h1 className="text-2xl font-semibold sm:text-3xl">{t('Channels')}</h1>
          <p className="mt-1 text-muted-foreground">
            {can.manageChannels
              ? t('Connect the accounts PostFlow Pro will publish to.')
              : t('Only the owner and admins of this workspace can connect or disconnect channels.')}
          </p>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          {isLoading
            ? LIVE_PLATFORMS.map((p) => <Skeleton key={p} className="h-40 w-full rounded-xl" />)
            : LIVE_PLATFORMS.map((platform) => (
                <ConnectionModeSelector
                  key={platform}
                  platform={platform}
                  account={getAccount(platform)}
                  onConnect={handleConnect}
                  onDisconnect={handleDisconnect}
                  canManage={can.manageChannels}
                />
              ))}
        </div>

        <div>
          <h2 className="text-sm font-medium text-muted-foreground">{t('Coming soon')}</h2>
          <div className="mt-3 flex flex-wrap gap-3">
            {UPCOMING_PLATFORMS.map((platform) => {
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
