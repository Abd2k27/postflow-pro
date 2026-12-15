import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { Platform, PLATFORM_CONFIG, SocialAccount } from '@/types/post';
import { CheckCircle2, Link2, Unlink } from 'lucide-react';
import { cn } from '@/lib/utils';

// Meta only allows publishing to Pages and Instagram professional accounts (no personal profiles)
const REQUIREMENTS: Partial<Record<Platform, { text: string; linkLabel: string; href: string }>> = {
  facebook: {
    text: 'Publishing works with Facebook Pages you manage. Personal profiles are not supported by Meta.',
    linkLabel: 'Create a Page',
    href: 'https://www.facebook.com/pages/create',
  },
  instagram: {
    text: 'Requires an Instagram Business or Creator account linked to a Facebook Page. Personal accounts are not supported by Meta.',
    linkLabel: 'Switch to a professional account',
    href: 'https://help.instagram.com/502981923235522',
  },
  tiktok: {
    text: 'Publish videos directly to your TikTok profile. You choose the privacy level for every post.',
    linkLabel: '',
    href: '',
  },
};

interface ConnectionModeSelectorProps {
  platform: Platform;
  account?: SocialAccount;
  onConnect: (platform: Platform) => void;
  onDisconnect: (accountId: string, platform: Platform) => void;
  /** Owners and admins only; others see the status without buttons. */
  canManage?: boolean;
}

export function ConnectionModeSelector({
  platform,
  account,
  onConnect,
  onDisconnect,
  canManage = true,
}: ConnectionModeSelectorProps) {
  const { t } = useTranslation();
  const Icon = PlatformIcons[platform];
  const config = PLATFORM_CONFIG[platform];
  const isConnected = account?.connected ?? false;
  const req = REQUIREMENTS[platform];

  return (
    <div
      className={cn(
        'flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-soft transition-colors',
        isConnected ? 'border-success/30' : 'border-border/70'
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', PLATFORM_TILE[platform])}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight">{config.label}</p>
          {isConnected ? (
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-success">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              {account?.username ? t('Connected as {{name}}', { name: account.username }) : t('Connected')}
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-muted-foreground">{t('Not connected')}</p>
          )}
        </div>
        {!canManage ? null : isConnected ? (
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0 gap-1.5 text-muted-foreground hover:text-destructive"
            onClick={() => onDisconnect(account!.id, platform)}
          >
            <Unlink className="h-3.5 w-3.5" /> {t('Disconnect')}
          </Button>
        ) : (
          <Button size="sm" className="shrink-0 gap-1.5" onClick={() => onConnect(platform)}>
            <Link2 className="h-3.5 w-3.5" /> {t('Connect')}
          </Button>
        )}
      </div>

      {req && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t(req.text)}{' '}
          {req.href && (
            <a
              href={req.href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-primary hover:underline"
            >
              {t(req.linkLabel)}
            </a>
          )}
        </p>
      )}
    </div>
  );
}
