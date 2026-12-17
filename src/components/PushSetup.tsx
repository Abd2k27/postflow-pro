import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Bell, BellOff, BellRing, Loader2, Share, SquarePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { disablePush, enablePush, pushState, refreshPushSubscription, sendTestPush, type PushState } from '@/lib/push';

/** Turns publish-reminder notifications on or off for this device. */
export function PushSetup({ className }: { className?: string }) {
  const { t } = useTranslation();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void pushState().then(setState);
    void refreshPushSubscription();
  }, []);

  const turnOn = async () => {
    setBusy(true);
    try {
      const next = await enablePush();
      setState(next);
      if (next === 'on') {
        const sent = await sendTestPush().catch(() => 0);
        toast.success(sent ? t('Notifications are on. A test notification is on its way.') : t('Notifications are on for this device.'));
      } else if (next === 'denied') toast.error(t('Notifications are blocked for this site in your browser settings.'));
    } catch (e) {
      toast.error(e instanceof Error ? t(e.message) : t('Could not turn on notifications'));
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    try {
      await disablePush();
      setState('off');
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    try {
      const sent = await sendTestPush();
      if (sent) toast.success(t('Test notification sent'));
      else toast.error(t('No device received it. Turn notifications off and on again.'));
    } catch {
      toast.error(t('Could not send the test notification'));
    } finally {
      setBusy(false);
    }
  };

  if (state === null) return null;

  return (
    <div className={cn('rounded-2xl border border-border/80 bg-card p-4', className)}>
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
            state === 'on' ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground'
          )}
        >
          {state === 'on' ? <BellRing className="h-5 w-5" /> : state === 'denied' ? <BellOff className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {state === 'on' ? t('Reminders arrive on this device') : t('Get reminders on your phone')}
          </p>
          <p className="text-xs text-muted-foreground">
            {state === 'on'
              ? t('You get a notification when a post is ready to publish.')
              : state === 'denied'
                ? t('Notifications are blocked for this site in your browser settings.')
                : state === 'unsupported'
                  ? t('This browser cannot receive notifications. Open PostFlow Pro in Chrome or Safari on your phone.')
                  : state === 'ios-install'
                    ? t('On iPhone, add PostFlow Pro to your Home Screen first (iOS 16.4 or later):')
                    : t('Turn on notifications so you never miss the time to post. Do it on the phone you publish from.')}
          </p>
        </div>
        {state === 'off' && (
          <Button size="sm" className="gap-1.5" disabled={busy} onClick={turnOn}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bell className="h-3.5 w-3.5" />} {t('Turn on notifications')}
          </Button>
        )}
        {state === 'on' && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={test}>
              {t('Send a test')}
            </Button>
            <Button size="sm" variant="ghost" className="text-muted-foreground" disabled={busy} onClick={turnOff}>
              {t('Turn off')}
            </Button>
          </div>
        )}
      </div>
      {state === 'ios-install' && (
        <ol className="mt-3 space-y-1.5 pl-[52px] text-xs text-muted-foreground">
          <li className="flex items-center gap-1.5">
            1. {t('In Safari, tap')} <Share className="h-3.5 w-3.5 text-foreground" /> {t('Share')}
          </li>
          <li className="flex items-center gap-1.5">
            2. {t('Choose')} <SquarePlus className="h-3.5 w-3.5 text-foreground" /> {t('Add to Home Screen')}
          </li>
          <li>3. {t('Open PostFlow Pro from your Home Screen and turn notifications on here.')}</li>
        </ol>
      )}
    </div>
  );
}
