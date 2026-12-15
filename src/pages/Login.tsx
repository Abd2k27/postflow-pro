import { useTranslation } from 'react-i18next';
import { supabase } from '@/lib/supabase';
import { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { AuthLegalLinks } from '@/components/AuthLegalLinks';
import { Layers, Loader2 } from 'lucide-react';

export default function Login() {
  const { t } = useTranslation();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextParam = searchParams.get('next');
  const next = nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : null;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const { error } = await signIn(email, password);
    setLoading(false);
    if (error) {
      setError(error.message);
    } else {
      if (next) return navigate(next);
      // Land where the user chose in Settings → Preferences.
      const { data: auth } = await supabase.auth.getUser();
      const { data } = auth.user
        ? await supabase.from('profiles').select('preferences').eq('id', auth.user.id).maybeSingle()
        : { data: null };
      const landing = (data?.preferences as { landingPage?: string } | null)?.landingPage;
      navigate(landing && ['/dashboard', '/history', '/create'].includes(landing) ? landing : '/dashboard');
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4">
      <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-pastel-lilac blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-pastel-sky blur-3xl" />
      <Card className="relative w-full max-w-sm shadow-lift">
        <CardHeader className="items-center text-center">
          <Link to="/" className="mb-2 block">
            <img src="/Postflow_Pro.png" alt={t('PostFlow Pro')} className="h-12 w-12 rounded-xl object-cover" />
          </Link>
          <CardTitle className="text-2xl font-semibold tracking-tight">{t('Sign in to PostFlow Pro')}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">{t('Email')}</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('you@example.com')}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">{t('Password')}</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('Sign in')}
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              {t("Don't have an account?")}{' '}
              <Link to={next ? `/signup?next=${encodeURIComponent(next)}` : '/signup'} className="font-medium text-primary hover:underline">
                {t('Sign up')}
              </Link>
            </p>
            <div className="border-t pt-4">
              <AuthLegalLinks />
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
