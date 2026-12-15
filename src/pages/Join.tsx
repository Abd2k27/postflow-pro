import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentWorkspace } from '@/contexts/WorkspaceContext';
import { useCompleteOnboarding, useProfile } from '@/hooks/useProfile';
import { supabase } from '@/lib/supabase';

type InviteStatus = 'valid' | 'used' | 'expired' | 'own' | 'member';

/** Landing page of a team invite link: /join/<token>. */
export default function Join() {
  const { token = '' } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { session, loading } = useAuth();
  const { switchWorkspace } = useCurrentWorkspace();
  const { data: profile } = useProfile();
  const completeOnboarding = useCompleteOnboarding();
  const [joining, setJoining] = useState(false);

  const { data: invite, isLoading } = useQuery({
    queryKey: ['invite', token],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_workspace_invite', { p_token: token });
      if (error) throw error;
      return data as { owner_name: string; status: InviteStatus } | null;
    },
    enabled: !!session && /^[0-9a-f-]{36}$/i.test(token),
    retry: false,
  });

  useEffect(() => {
    document.title = 'PostFlow Pro';
  }, []);

  const next = encodeURIComponent(`/join/${token}`);

  const join = async () => {
    setJoining(true);
    const { data: ownerId, error } = await supabase.rpc('accept_workspace_invite', { p_token: token });
    setJoining(false);
    if (error) return toast.error(t(error.message));
    // Members work in someone else's workspace: they do not need the channel onboarding.
    if (profile && !profile.onboardingCompleted) await completeOnboarding.mutateAsync().catch(() => undefined);
    await qc.invalidateQueries({ queryKey: ['workspaces'] });
    switchWorkspace(ownerId as string);
    toast.success(t('Welcome to the team!'));
    navigate('/dashboard', { replace: true });
  };

  let body: React.ReactNode;
  if (loading || (session && isLoading)) {
    body = <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />;
  } else if (!session) {
    body = (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">{t('You have been invited to a team')}</h1>
        <p className="text-sm text-muted-foreground">{t('Sign in or create a free account to join this PostFlow Pro workspace.')}</p>
        <div className="flex flex-col gap-2">
          <Button asChild>
            <Link to={`/signup?next=${next}`}>{t('Create account')}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to={`/login?next=${next}`}>{t('Sign in')}</Link>
          </Button>
        </div>
      </>
    );
  } else if (!invite) {
    body = <p className="text-sm text-muted-foreground">{t('This invite link is not valid.')}</p>;
  } else {
    const messages: Record<Exclude<InviteStatus, 'valid'>, string> = {
      used: t('This invite link has already been used'),
      expired: t('This invite link has expired'),
      own: t('This is your own workspace'),
      member: t('You are already a member of this workspace.'),
    };
    body = (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">
          {t('Join {{name}}’s workspace', { name: invite.owner_name })}
        </h1>
        {invite.status === 'valid' ? (
          <>
            <p className="text-sm text-muted-foreground">
              {t('You will share their channels, posts, ideas and media, and can publish on their behalf.')}
            </p>
            <Button onClick={join} disabled={joining}>
              {joining && <Loader2 className="h-4 w-4 animate-spin" />} {t('Join the workspace')}
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{messages[invite.status]}</p>
            <Button variant="outline" onClick={() => navigate('/dashboard')}>
              {t('Go to dashboard')}
            </Button>
          </>
        )}
      </>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm space-y-5 rounded-3xl border border-border/80 bg-card p-8 text-center shadow-lift">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-pastel-lilac">
          <Users className="h-6 w-6" />
        </span>
        {body}
      </div>
    </div>
  );
}
