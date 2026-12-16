import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { PUBLISHERS, requireRole } from '../_shared/workspace.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: req.headers.get('Authorization')! } } }
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) throw new Error('Unauthorized');

    const { post_id, platform, platform_post_id } = await req.json();
    if (!post_id || (!platform && !platform_post_id)) throw new Error('Missing post_id or channel');

    // Access check: the caller must belong to the post's workspace (RLS also enforces it below)
    const { data: post } = await supabase
      .from('posts')
      .select('id, user_id')
      .eq('id', post_id)
      .maybeSingle();
    if (!post) throw new Error('Post not found');

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );
    await requireRole(supabaseAdmin, user.id, post.user_id, PUBLISHERS);

    // Reset the platform_post status to pending
    // Only a failed channel is retried: published ones are never sent twice.
    let reset = supabase
      .from('platform_posts')
      .update({ status: 'pending', error_message: null })
      .eq('post_id', post_id)
      .eq('status', 'failed');
    reset = platform_post_id ? reset.eq('id', platform_post_id) : reset.eq('platform', platform);
    const { error } = await reset;

    if (error) throw error;

    // Trigger publish for just this platform via the publish function

    // Re-invoke publish-post which will handle all pending platform_posts
    await supabaseAdmin.functions.invoke('publish-post', {
      body: { post_id },
    });

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
