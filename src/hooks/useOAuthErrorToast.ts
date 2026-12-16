import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import i18n from '@/i18n';

/** Shows the error returned by oauth-callback (?error=...) once, then removes it from the URL. */
export function useOAuthErrorToast() {
  const [searchParams, setSearchParams] = useSearchParams();
  const error = searchParams.get('error');
  const limited = searchParams.get('limited');

  // Some Pages / Instagram accounts did not fit in the plan
  useEffect(() => {
    const m = limited?.match(/^(\d+):(\d+)$/);
    if (!m) return;
    toast.warning(
      i18n.t('{{count}} Pages or accounts were not added: your plan allows {{limit}} connected accounts.', {
        count: Number(m[1]),
        limit: Number(m[2]),
      }),
      { duration: 10000 }
    );
    const next = new URLSearchParams(searchParams);
    next.delete('limited');
    setSearchParams(next, { replace: true });
  }, [limited, searchParams, setSearchParams]);

  useEffect(() => {
    if (!error) return;
    const limit = error.match(/^ACCOUNT_LIMIT:(\d+)$/)?.[1];
    if (limit) {
      toast.error(i18n.t('Your plan allows {{count}} connected accounts. Disconnect one to add another.', { count: Number(limit) }), {
        duration: 8000,
      });
    } else {
      toast.error(i18n.t('Account connection failed: {{error}}', { error }));
    }
    const next = new URLSearchParams(searchParams);
    next.delete('error');
    setSearchParams(next, { replace: true });
  }, [error, searchParams, setSearchParams]);
}
