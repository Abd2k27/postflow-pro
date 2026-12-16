import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { signState, safeRedirectUrl } from '../_shared/oauthState.ts';
import { MANAGERS, requireRole, resolveWorkspace } from '../_shared/workspace.ts';
import { LINKEDIN_SCOPES, linkedinCredentials, linkedinPagesEnabled, linkedinProfileEnabled, type LinkedInApp } from '../_shared/linkedin.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Unauthorized');

    const body = await req.json().catch(() => ({}));
    // { info: true }: which LinkedIn options the app offers (profiles only, or Pages too)
    if (body.info) return json({ profile: linkedinProfileEnabled(), pages: linkedinPagesEnabled() });

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const ownerId = await resolveWorkspace(admin, user.id, body.workspace_id);
    await requireRole(admin, user.id, ownerId, MANAGERS);

    // "profile": the member's own profile. "pages": the company Pages they manage.
    const app: LinkedInApp = body.kind === 'pages' ? 'pages' : 'profile';
    const { id } = linkedinCredentials(app);

    const state = await signState({
      user_id: ownerId,
      platform: 'linkedin',
      linkedin_app: app,
      redirect_url: safeRedirectUrl(body.redirect_path),
    });

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: id,
      redirect_uri: `${Deno.env.get('SUPABASE_URL')}/functions/v1/oauth-callback`,
      scope: LINKEDIN_SCOPES[app],
      state,
    });
    return json({ url: `https://www.linkedin.com/oauth/v2/authorization?${params}` });
  } catch (err) {
    return json({ error: (err as Error).message }, 400);
  }
});
