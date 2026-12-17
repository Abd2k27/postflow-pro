import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { BellRing, Loader2, Plus, Unlink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { PushSetup } from '@/components/PushSetup';
import { useAddReminderAccount } from '@/hooks/useReminders';
import { PLATFORM_CONFIG, type Platform, type SocialAccount } from '@/types/post';
import { cn } from '@/lib/utils';

const REMINDER_PLATFORMS: Platform[] = ['instagram', 'facebook', 'tiktok', 'linkedin', 'twitter', 'youtube'];

interface Props {
  accounts: SocialAccount[];
  onDisconnect: (account: SocialAccount) => void;
  canManage: boolean;
  canAdd: boolean;
  limitReason: string;
}

/** Channels PostFlow Pro cannot publish to with an API: it reminds the team to publish them by hand. */
export function ReminderChannels({ accounts, onDisconnect, canManage, canAdd, limitReason }: Props) {
  const { t } = useTranslation();
  const add = useAddReminderAccount();
  const [platform, setPlatform] = useState<Platform>('instagram');
  const [username, setUsername] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) return toast.error(t('Enter the account name'));
    try {
      await add.mutateAsync({ platform, username: username.trim() });
      setUsername('');
      toast.success(t('Reminder channel added'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      toast.error(msg.includes('ACCOUNT_LIMIT') ? limitReason : t('Could not add the channel'));
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-border/70 bg-card p-4 shadow-soft sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <BellRing className="h-5 w-5" />
        </span>
        <div>
          <p className="font-semibold leading-tight">{t('Reminder channels')}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('For accounts the platforms do not let apps publish to, like an Instagram personal account or a Facebook profile. Schedule posts as usual: at the scheduled time you get a notification, and you publish in a few taps from your phone.')}
          </p>
        </div>
      </div>

      {accounts.length > 0 && (
        <ul className="divide-y divide-border/70 rounded-lg border border-border/70">
          {accounts.map((a) => {
            const Icon = PlatformIcons[a.platform];
            return (
              <li key={a.id} className="flex items-center gap-3 px-3 py-2">
                <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', PLATFORM_TILE[a.platform])}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  @{a.username} <span className="font-normal text-muted-foreground">· {PLATFORM_CONFIG[a.platform].label}</span>
                </span>
                {canManage && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 shrink-0 gap-1.5 text-muted-foreground hover:text-destructive"
                    onClick={() => onDisconnect(a)}
                  >
                    <Unlink className="h-3.5 w-3.5" /> {t('Remove')}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {canManage && (
        <form onSubmit={submit} className="space-y-2">
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('Network')}>
            {REMINDER_PLATFORMS.map((p) => {
              const Icon = PlatformIcons[p];
              const active = p === platform;
              return (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setPlatform(p)}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition',
                    active ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Icon className="h-3 w-3" /> {PLATFORM_CONFIG[p].label}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <Input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={t('Account name, e.g. @mybrand')}
              maxLength={60}
              className="flex-1"
            />
            <span title={!canAdd ? limitReason : undefined}>
              <Button type="submit" className="gap-1.5" disabled={!canAdd || add.isPending}>
                {add.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} {t('Add')}
              </Button>
            </span>
          </div>
        </form>
      )}

      <PushSetup className="bg-muted/40" />
    </div>
  );
}
