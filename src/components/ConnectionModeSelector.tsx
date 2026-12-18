import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { Platform, PLATFORM_CONFIG, SocialAccount } from '@/types/post';
import { Building2, CheckCircle2, Info, Link2, Plus, RefreshCw, Unlink } from 'lucide-react';
import { handle } from '@/lib/channels';
import { cn } from '@/lib/utils';

// Meta only allows publishing to Pages and Instagram professional accounts (no personal profiles)
const REQUIREMENTS: Partial<Record<Platform, { text: string; linkLabel: string; href: string }>> = {
  facebook: {
    text: 'Publishing works with Facebook Pages you manage. For a personal profile, add it as a reminder channel below.',
    linkLabel: 'Create a Page',
    href: 'https://www.facebook.com/pages/create',
  },
  instagram: {
    text: 'Requires an Instagram Business or Creator account linked to a Facebook Page. For a personal account, add it as a reminder channel below.',
    linkLabel: 'Switch to a professional account',
    href: 'https://help.instagram.com/502981923235522',
  },
  tiktok: {
    text: 'Publish videos directly to your TikTok profile. You choose the privacy level for every post.',
    linkLabel: '',
    href: '',
  },
  linkedin: {
    text: 'Publish text, images and videos to your LinkedIn profile, and to the company Pages you manage.',
    linkLabel: '',
    href: '',
  },
  youtube: {
    text: 'Publish videos to your YouTube channel. Vertical videos of 3 minutes or less become Shorts.',
    linkLabel: 'Create a channel',
    href: 'https://www.youtube.com/create_channel',
  },
};

// The platform connects the account signed in on this browser: how to add a different one.
const ANOTHER_ACCOUNT_HINT: Partial<Record<Platform, string>> = {
  tiktok: 'To add another TikTok account, first sign out of TikTok on tiktok.com (or switch account there): TikTok connects the account signed in on this browser.',
  facebook: 'Each Page you select in Facebook becomes its own channel. To add Pages later, click Add an account and select them.',
  instagram: 'Each Instagram account linked to the Pages you select becomes its own channel. To add accounts later, click Add an account and select their Pages.',
  youtube: 'To add another channel, choose it (or its Google account) on the Google sign-in screen.',
  linkedin: 'To add another LinkedIn profile, first sign out of LinkedIn on linkedin.com: LinkedIn connects the account signed in on this browser.',
};

interface ConnectionModeSelectorProps {
  platform: Platform;
  /** Connected accounts of this network (several are allowed). */
  accounts: SocialAccount[];
  onConnect: (platform: Platform) => void;
  onDisconnect: (account: SocialAccount) => void;
  /** Owners and admins only; others see the status without buttons. */
  canManage?: boolean;
  /** False when the plan's account limit is reached. */
  canAdd?: boolean;
  limitReason?: string;
  /** A second way to connect (LinkedIn: company Pages). */
  secondary?: { label: string; onClick: () => void };
}

export function ConnectionModeSelector({
  platform,
  accounts,
  onConnect,
  onDisconnect,
  canManage = true,
  canAdd = true,
  limitReason,
  secondary,
}: ConnectionModeSelectorProps) {
  const { t } = useTranslation();
  const Icon = PlatformIcons[platform];
  const config = PLATFORM_CONFIG[platform];
  const isConnected = accounts.length > 0;
  const req = REQUIREMENTS[platform];
  const hint = ANOTHER_ACCOUNT_HINT[platform];

  return (
    <div
      className={cn(
        'flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-soft transition-colors sm:p-5',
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
              {t('{{count}} account(s) connected', { count: accounts.length })}
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-muted-foreground">{t('Not connected')}</p>
          )}
        </div>
        {canManage && (
          <span title={!canAdd ? limitReason : undefined}>
            <Button
              size="sm"
              variant={isConnected ? 'outline' : 'default'}
              className="shrink-0 gap-1.5 max-sm:h-9"
              disabled={!canAdd}
              onClick={() => onConnect(platform)}
              aria-label={isConnected ? t('Add an account') : t('Connect')}
            >
              {isConnected ? <Plus className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
              {isConnected ? (
                <>
                  <span className="sm:hidden">{t('Add')}</span>
                  <span className="hidden sm:inline">{t('Add an account')}</span>
                </>
              ) : (
                t('Connect')
              )}
            </Button>
          </span>
        )}
      </div>

      {isConnected && (
        <ul className="divide-y divide-border/70 rounded-lg border border-border/70">
          {accounts.map((a) => (
            <li key={a.id} className="flex items-center gap-2 px-3 py-1.5 sm:gap-3 sm:py-2">
              {a.avatarUrl ? (
                <img src={a.avatarUrl} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
              ) : (
                <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', PLATFORM_TILE[platform])}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
              )}
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{handle(a.username) || config.label}</span>
              {/* Reconnecting refreshes the token and its permissions: it never takes a new slot, so it
                  stays available at the plan's limit. LinkedIn Pages use their own app, so not there. */}
              {canManage && platform !== 'linkedin' && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 w-9 shrink-0 gap-1.5 p-0 text-muted-foreground sm:h-8 sm:w-auto sm:px-3 xl:w-8 xl:px-0 2xl:w-auto 2xl:px-3"
                  title={t('Sign in again to refresh access and permissions')}
                  aria-label={t('Reconnect')}
                  onClick={() => onConnect(platform)}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> <span className="hidden sm:inline xl:hidden 2xl:inline">{t('Reconnect')}</span>
                </Button>
              )}
              {canManage && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 w-9 shrink-0 gap-1.5 p-0 text-muted-foreground hover:text-destructive sm:h-8 sm:w-auto sm:px-3 xl:w-8 xl:px-0 2xl:w-auto 2xl:px-3"
                  onClick={() => onDisconnect(a)}
                  title={t('Disconnect')}
                  aria-label={t('Disconnect')}
                >
                  <Unlink className="h-3.5 w-3.5" /> <span className="hidden sm:inline xl:hidden 2xl:inline">{t('Disconnect')}</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canManage && secondary && (
        <Button
          variant="outline"
          size="sm"
          className="w-fit gap-1.5"
          disabled={!canAdd}
          title={!canAdd ? limitReason : undefined}
          onClick={secondary.onClick}
        >
          <Building2 className="h-3.5 w-3.5" /> {secondary.label}
        </Button>
      )}

      {isConnected && canManage && hint && (
        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {t(hint)}
        </p>
      )}

      {req && !isConnected && (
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
