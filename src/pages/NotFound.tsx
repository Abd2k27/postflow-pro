import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';

const NotFound = () => {
  const location = useLocation();
  const { t } = useTranslation();

  useEffect(() => {
    console.error('404 Error: User attempted to access non-existent route:', location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader />
      <main className="container flex flex-1 items-center py-16">
        <div className="mx-auto w-full max-w-xl rounded-[2rem] bg-pastel-sun px-8 py-16 text-center">
          <p className="text-7xl font-semibold tracking-tight">404</p>
          <p className="mt-4 text-xl font-semibold">{t('Oops! Page not found')}</p>
          <Link to="/" className="mt-8 inline-block">
            <Button size="lg">
              <ArrowLeft className="h-4 w-4" /> {t('Return to Home')}
            </Button>
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
};

export default NotFound;
