import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';

/** /l/:code — counts the click and sends the visitor to the original link. */
export default function ShortLink() {
  const { code } = useParams();
  const { t } = useTranslation();
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    supabase.rpc('follow_short_link', { p_code: code }).then(({ data }) => {
      if (typeof data === 'string' && /^https?:\/\//i.test(data)) window.location.replace(data);
      else setMissing(true);
    });
  }, [code]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-2 p-6 text-center">
      {missing ? (
        <>
          <p className="text-lg font-semibold">{t('This link does not exist or was deleted')}</p>
          <a href="/" className="text-sm text-primary hover:underline">PostFlow Pro</a>
        </>
      ) : (
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      )}
    </div>
  );
}
