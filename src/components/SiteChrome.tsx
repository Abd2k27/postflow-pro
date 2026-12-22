import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { PUBLISHER, SUPPORT_EMAIL } from '@/lib/site';

/** Public site header (homepage, legal pages, 404). On the homepage, links scroll to its sections. */
export function SiteHeader({ onHome = false }: { onHome?: boolean }) {
  const { t } = useTranslation();
  const anchor = (id: string) => (onHome ? `#${id}` : `/#${id}`);
  return (
    <header className="sticky top-0 z-50 w-full bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="container flex h-16 items-center justify-between gap-2">
        <Link to="/" className="flex min-w-0 items-center gap-2.5">
          <img src="/Postflow_Pro.png" alt={t('PostFlow Pro')} className="h-8 w-8 shrink-0 rounded-lg object-cover" />
          <span className="truncate text-lg font-bold tracking-tight">{t('PostFlow Pro')}</span>
        </Link>
        <nav className="hidden items-center gap-8 text-sm font-medium text-muted-foreground lg:flex">
          <a href={anchor('features')} className="transition-colors hover:text-foreground">{t('Features')}</a>
          <a href={anchor('channels')} className="transition-colors hover:text-foreground">{t('Channels')}</a>
          <a href={anchor('pricing')} className="transition-colors hover:text-foreground">{t('Pricing')}</a>
          <a href={anchor('faq')} className="transition-colors hover:text-foreground">{t('FAQ')}</a>
        </nav>
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <LanguageSwitcher />
          <Link to="/login" className="hidden sm:block">
            <Button variant="outline" size="sm">{t('Log in')}</Button>
          </Link>
          <Link to="/signup">
            <Button size="sm">
              <span className="sm:hidden">{t('Sign up')}</span>
              <span className="hidden sm:inline">{t('Get started for free')}</span>
            </Button>
          </Link>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ onHome = false }: { onHome?: boolean }) {
  const { t } = useTranslation();
  const anchor = (id: string) => (onHome ? `#${id}` : `/#${id}`);
  return (
    <footer className="border-t border-border/80">
      <div className="container flex flex-col gap-8 py-12 md:flex-row md:items-start md:justify-between">
        <div className="max-w-xs space-y-3">
          <div className="flex items-center gap-2.5">
            <img src="/Postflow_Pro.png" alt={t('PostFlow Pro')} className="h-7 w-7 rounded-lg object-cover" />
            <span className="font-bold tracking-tight">{t('PostFlow Pro')}</span>
          </div>
          <p className="text-sm text-muted-foreground">
            {t('Publish and schedule to Facebook, Instagram, TikTok, LinkedIn and YouTube from one place.')}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-10 text-sm sm:grid-cols-3">
          <div className="space-y-2">
            <p className="font-semibold">{t('Product')}</p>
            <a href={anchor('features')} className="block text-muted-foreground hover:text-foreground">{t('Features')}</a>
            <a href={anchor('pricing')} className="block text-muted-foreground hover:text-foreground">{t('Pricing')}</a>
            <Link to="/signup" className="block text-muted-foreground hover:text-foreground">{t('Sign up')}</Link>
          </div>
          <div className="space-y-2">
            <p className="font-semibold">{t('Legal')}</p>
            <Link to="/terms" className="block text-muted-foreground hover:text-foreground">{t('Terms of Service')}</Link>
            <Link to="/privacy-policy" className="block text-muted-foreground hover:text-foreground">{t('Privacy Policy')}</Link>
            <Link to="/data-deletion" className="block text-muted-foreground hover:text-foreground">{t('Data Deletion')}</Link>
          </div>
          <div className="space-y-2">
            <p className="font-semibold">{t('Contact')}</p>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="block text-muted-foreground hover:text-foreground">{t('Support')}</a>
          </div>
        </div>
      </div>
      <div className="container space-y-2 border-t border-border/80 py-6 text-xs text-muted-foreground">
        <p>
          {t('PostFlow Pro is published by {{name}} ({{registration}}).', PUBLISHER)} {PUBLISHER.address}.{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:text-foreground">{SUPPORT_EMAIL}</a>
        </p>
        <p>
          © {new Date().getFullYear()} PostFlow Pro. Facebook and Instagram are trademarks of Meta Platforms, Inc. TikTok is a trademark of ByteDance Ltd.
        </p>
      </div>
    </footer>
  );
}
