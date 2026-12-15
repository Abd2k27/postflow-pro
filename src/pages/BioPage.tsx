import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import type { BioPage, BioTheme } from '@/hooks/useContentTools';

export const BIO_THEMES: Record<BioTheme, { page: string; button: string; text: string }> = {
  light: { page: 'bg-[#f7f5f2]', button: 'bg-white text-neutral-900 shadow-sm hover:shadow-md', text: 'text-neutral-900' },
  dark: { page: 'bg-neutral-900', button: 'bg-white/10 text-white hover:bg-white/20', text: 'text-white' },
  peach: { page: 'bg-[#ffe4d6]', button: 'bg-white text-neutral-900 shadow-sm hover:shadow-md', text: 'text-neutral-900' },
  mint: { page: 'bg-[#d9f2e4]', button: 'bg-white text-neutral-900 shadow-sm hover:shadow-md', text: 'text-neutral-900' },
  lilac: { page: 'bg-[#e8e1fb]', button: 'bg-white text-neutral-900 shadow-sm hover:shadow-md', text: 'text-neutral-900' },
};

type PublicPage = Pick<BioPage, 'title' | 'bio' | 'avatarUrl' | 'theme' | 'links'>;

/** The page itself (also used as the live preview in Settings). */
export function BioPageView({ page, compact = false }: { page: PublicPage; compact?: boolean }) {
  const theme = BIO_THEMES[page.theme] ?? BIO_THEMES.light;
  return (
    <div className={cn('flex h-full min-h-full flex-col items-center overflow-y-auto px-5', compact ? 'py-8' : 'min-h-screen py-14', theme.page, theme.text)}>
      <div className="flex w-full max-w-md flex-1 flex-col items-center">
        {page.avatarUrl ? (
          <img src={page.avatarUrl} alt="" className="h-20 w-20 rounded-full object-cover" />
        ) : (
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-black/10 text-2xl font-semibold">
            {(page.title || '?').trim()[0]?.toUpperCase()}
          </div>
        )}
        <h1 className="mt-4 text-center text-xl font-bold">{page.title}</h1>
        {page.bio && <p className="mt-2 whitespace-pre-line text-center text-sm opacity-80">{page.bio}</p>}
        <div className="mt-7 w-full space-y-3">
          {page.links.map((l, i) => (
            <a
              key={i}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className={cn('block w-full rounded-2xl px-5 py-4 text-center text-sm font-semibold transition', theme.button)}
            >
              {l.title}
            </a>
          ))}
        </div>
      </div>
      <a href="/" className="mt-10 text-xs opacity-60 hover:opacity-100">
        PostFlow Pro
      </a>
    </div>
  );
}

/** Public page at /bio/:slug — no login needed. */
export default function PublicBioPage() {
  const { slug } = useParams();
  const { t } = useTranslation();
  const [page, setPage] = useState<PublicPage | null | undefined>(undefined);

  useEffect(() => {
    supabase.rpc('get_bio_page', { p_slug: slug }).then(({ data }) => {
      if (!data) return setPage(null);
      setPage({ title: data.title, bio: data.bio, avatarUrl: data.avatar_url, theme: data.theme, links: data.links ?? [] });
    });
  }, [slug]);

  useEffect(() => {
    if (page) document.title = page.title || 'PostFlow Pro';
  }, [page]);

  if (page === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (page === null) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="text-lg font-semibold">{t('This page does not exist')}</p>
        <a href="/" className="text-sm text-primary hover:underline">PostFlow Pro</a>
      </div>
    );
  }
  return <BioPageView page={page} />;
}
