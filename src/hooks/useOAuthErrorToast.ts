import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import i18n from '@/i18n';

/** Shows the error returned by oauth-callback (?error=...) once, then removes it from the URL. */
export function useOAuthErrorToast() {
  const [searchParams, setSearchParams] = useSearchParams();
  const error = searchParams.get('error');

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
