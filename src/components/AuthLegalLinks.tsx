import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function AuthLegalLinks() {
  const { t } = useTranslation();
  return (
    <p className="text-center text-xs leading-5 text-muted-foreground">
      {t('By continuing, you agree to our')}{' '}
      <Link to="/terms" className="font-medium text-primary hover:underline">
        {t('Terms of Service')}
      </Link>{' '}
      {t('and')}{' '}
      <Link to="/privacy-policy" className="font-medium text-primary hover:underline">
        {t('Privacy Policy')}
      </Link>
      .
    </p>
  );
}
