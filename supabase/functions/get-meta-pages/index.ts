import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { isMetaChannel, pagesFor } from '../_shared/meta.ts';
import { resolveWorkspace } from '../_shared/workspace.ts';
import { findAccount } from '../_shared/accounts.ts';

// Lists the Facebook Pages (and linked Instagram professional accounts) the user granted,
// so the composer can let them choose where to publish. Never returns Page tokens.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } }
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return json({ error: 'Unauthorized' }, 401);

    const { platform, workspace_id, account_id } = await req.json().catch(() => ({ platform: 'facebook' }));

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const account = await findAccount(
      admin,
      await resolveWorkspace(admin, user.id, workspace_id),
      platform === 'instagram' ? 'instagram' : 'facebook',
      account_id
    );
    if (!account?.access_token) return json({ error: 'Account not connected' }, 400);

    const pages = await pagesFor(account);
    return json({
      pages: pages.map(({ access_token: _t, ...p }) => p),
      // A Page / Instagram channel publishes to itself: nothing to choose.
      channel: isMetaChannel(account),
    });
  } catch (err) {
    return json({ error: err.message }, 400);
  }
});
