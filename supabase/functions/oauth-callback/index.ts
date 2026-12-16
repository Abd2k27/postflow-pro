import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { verifyState, type OAuthState } from '../_shared/oauthState.ts';
import { listPages } from '../_shared/meta.ts';
import { linkedinMember, linkedinPages, linkedinTokens } from '../_shared/linkedin.ts';
import { googleRedirectUri } from '../_shared/google.ts';

interface Channel {
  platform_user_id: string;
  username: string;
  avatar_url: string;
  access_token: string;
  refresh_token?: string | null;
  token_expires_at?: string | null;
  platform_settings: Record<string, unknown>;
}

/**
 * Saves several channels from one sign-in (Facebook Pages, Instagram accounts, LinkedIn
 * Pages). Those that do not fit in the plan are skipped; the app says how many.
 */
// deno-lint-ignore no-explicit-any
async function saveChannels(admin: any, state: OAuthState, channels: Channel[]): Promise<Response> {
  let skipped = 0;
  let limit: string | undefined;
  for (const c of channels) {
    const { error } = await admin.from('social_accounts').upsert({
      user_id: state.user_id,
      platform: state.platform,
      refresh_token: null,
      token_expires_at: null,
      ...c,
      connected: true,
      connected_at: new Date().toISOString(),
      connection_mode: 'auto',
    }, { onConflict: 'user_id,platform,platform_user_id' });
    if (!error) continue;
    const l = error.message?.match(/ACCOUNT_LIMIT:(\d+)/)?.[1];
    if (!l) throw error;
    limit = l;
    skipped++;
  }
  if (limit && skipped === channels.length) throw new Error(`ACCOUNT_LIMIT:${limit}`);
  const done = new URL(state.redirect_url);
  if (limit) done.searchParams.set('limited', `${skipped}:${limit}`);
  return Response.redirect(done.toString(), 302);
}

function withError(redirectUrl: string, message: string): string {
  const u = new URL(redirectUrl);
  u.searchParams.set('error', message);
  return u.toString();
}

serve(async (req) => {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const stateParam = url.searchParams.get('state');

  if (!stateParam) {
    return new Response('Missing state', { status: 400 });
  }

  let state: OAuthState;
  try {
    state = await verifyState(stateParam);
  } catch {
    return new Response('Invalid or expired state', { status: 400 });
  }

  if (!code) {
    // User denied access or the provider returned an error
    const reason = url.searchParams.get('error_description') || url.searchParams.get('error') || 'Authorization cancelled';
    return Response.redirect(withError(state.redirect_url, reason), 302);
  }

  const supabaseAdmin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  const redirectUri = `${Deno.env.get('SUPABASE_URL')}/functions/v1/oauth-callback`;

  try {
    let accessToken: string;
    let refreshToken: string | null = null;
    let expiresIn: number | null = null;
    let username = '';
    let platformUserId = '';
    let avatarUrl = '';

    if (state.platform === 'twitter') {
      const clientId = Deno.env.get('TWITTER_CLIENT_ID')!;
      const clientSecret = Deno.env.get('TWITTER_CLIENT_SECRET')!;

      const tokenRes = await fetch('https://api.twitter.com/2/oauth2/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
        },
        body: new URLSearchParams({
          code,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
          code_verifier: state.code_verifier ?? '',
        }),
      });
      const tokens = await tokenRes.json();
      if (tokens.error) throw new Error(tokens.error_description || tokens.error);
      accessToken = tokens.access_token;
      refreshToken = tokens.refresh_token ?? null;
      expiresIn = tokens.expires_in;

      const userRes = await fetch('https://api.twitter.com/2/users/me?user.fields=profile_image_url', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const userData = await userRes.json();
      username = `@${userData.data.username}`;
      platformUserId = userData.data.id;
      avatarUrl = userData.data.profile_image_url ?? '';

    } else if (state.platform === 'instagram' || state.platform === 'facebook') {
      const appId = Deno.env.get('META_APP_ID')!;
      const appSecret = Deno.env.get('META_APP_SECRET')!;

      const tokenRes = await fetch('https://graph.facebook.com/v25.0/oauth/access_token?' + new URLSearchParams({
        client_id: appId,
        client_secret: appSecret,
        redirect_uri: redirectUri,
        code,
      }));
      const tokens = await tokenRes.json();
      if (tokens.error) throw new Error(tokens.error.message);
      accessToken = tokens.access_token;
      expiresIn = tokens.expires_in;

      // Exchange for long-lived token
      const longRes = await fetch('https://graph.facebook.com/v25.0/oauth/access_token?' + new URLSearchParams({
        grant_type: 'fb_exchange_token',
        client_id: appId,
        client_secret: appSecret,
        fb_exchange_token: accessToken,
      }));
      const longTokens = await longRes.json();
      if (longTokens.access_token) {
        accessToken = longTokens.access_token;
        expiresIn = longTokens.expires_in ?? 5184000; // ~60 days
      }

      const meRes = await fetch(`https://graph.facebook.com/v25.0/me?fields=id&access_token=${accessToken}`);
      const me = await meRes.json();

      // Each Page / Instagram account becomes its own channel, like TikTok accounts.
      // Page tokens made from a long-lived user token do not expire.
      const isIg = state.platform === 'instagram';
      const pages = await listPages(accessToken);
      const channels = isIg
        ? pages.filter((p) => p.instagram).map((p) => ({
            platform_user_id: p.instagram!.id,
            username: `@${p.instagram!.username ?? p.instagram!.id}`,
            avatar_url: p.instagram!.profile_picture_url ?? '',
            access_token: p.access_token,
            platform_settings: { kind: 'ig', page_id: p.id, page_name: p.name },
          }))
        : pages.map((p) => ({
            platform_user_id: p.id,
            username: p.name,
            avatar_url: p.picture ?? '',
            access_token: p.access_token,
            platform_settings: { kind: 'page' },
          }));
      if (channels.length === 0) {
        throw new Error(isIg
          ? 'No Instagram professional account found. Link an Instagram Business or Creator account to one of your Facebook Pages, then reconnect.'
          : 'No Facebook Page found. Reconnect Facebook and select at least one Page.');
      }

      // The Facebook profile used to be the channel: its Pages / accounts replace it.
      if (me.id) {
        await supabaseAdmin
          .from('social_accounts')
          .update({ connected: false })
          .eq('user_id', state.user_id)
          .eq('platform', state.platform)
          .eq('platform_user_id', me.id);
      }

      return await saveChannels(supabaseAdmin, state, channels);

    } else if (state.platform === 'linkedin') {
      // Member profile, or the company Pages the member manages (separate LinkedIn app).
      const app = state.linkedin_app === 'pages' ? 'pages' : 'profile';
      const tokens = await linkedinTokens(app, { grant_type: 'authorization_code', code, redirect_uri: redirectUri });
      const expiresAt = new Date(Date.now() + (tokens.expires_in ?? 5184000) * 1000).toISOString();
      const common = {
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token ?? null,
        token_expires_at: expiresAt,
      };

      if (app === 'profile') {
        const me = await linkedinMember(tokens.access_token);
        if (!me.id) throw new Error('Could not identify the account. Please try again.');
        return await saveChannels(supabaseAdmin, state, [{
          platform_user_id: me.id,
          username: me.name,
          avatar_url: me.picture,
          ...common,
          platform_settings: { kind: 'person', urn: `urn:li:person:${me.id}`, app },
        }]);
      }

      const pages = await linkedinPages(tokens.access_token);
      if (pages.length === 0) throw new Error('No LinkedIn Page found. You must be an admin of the Page.');
      return await saveChannels(supabaseAdmin, state, pages.map((p) => ({
        platform_user_id: p.urn,
        username: p.name,
        avatar_url: '',
        ...common,
        platform_settings: { kind: 'org', urn: p.urn, app },
      })));

    } else if (state.platform === 'tiktok') {
      const clientKey = Deno.env.get('TIKTOK_CLIENT_KEY')!;
      const clientSecret = Deno.env.get('TIKTOK_CLIENT_SECRET')!;

      const tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_key: clientKey,
          client_secret: clientSecret,
          code,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
        }),
      });
      const tokens = await tokenRes.json();
      if (tokens.error) throw new Error(tokens.error.message || tokens.error);
      accessToken = tokens.access_token;
      refreshToken = tokens.refresh_token ?? null;
      expiresIn = tokens.expires_in;
      platformUserId = tokens.open_id ?? '';

      const userRes = await fetch('https://open.tiktokapis.com/v2/user/info/?fields=display_name,avatar_url', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const userData = await userRes.json();
      username = `@${userData.data?.user?.display_name ?? ''}`;
      avatarUrl = userData.data?.user?.avatar_url ?? '';

    } else if (state.platform === 'youtube') {
      const clientId = Deno.env.get('GOOGLE_CLIENT_ID')!;
      const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET')!;

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          // Must match the URI sent by connect-youtube
          redirect_uri: googleRedirectUri(),
          grant_type: 'authorization_code',
        }),
      });
      const tokens = await tokenRes.json();
      if (tokens.error) throw new Error(tokens.error_description || tokens.error);
      accessToken = tokens.access_token;
      refreshToken = tokens.refresh_token ?? null;
      expiresIn = tokens.expires_in;

      const channelRes = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const channelData = await channelRes.json();
      const channel = channelData.items?.[0];
      if (!channel) throw new Error('No YouTube channel on this Google account. Create one on youtube.com, then connect again.');
      username = channel?.snippet?.title ?? '';
      platformUserId = channel?.id ?? '';
      avatarUrl = channel?.snippet?.thumbnails?.default?.url ?? '';
    } else {
      throw new Error(`Unsupported platform: ${state.platform}`);
    }

    const tokenExpiresAt = expiresIn
      ? new Date(Date.now() + expiresIn * 1000).toISOString()
      : null;

    if (!platformUserId) throw new Error('Could not identify the account. Please try again.');

    // One row per connected identity: connecting the same account again refreshes it,
    // another account of the same network is added next to it.
    const { error: upsertError } = await supabaseAdmin
      .from('social_accounts')
      .upsert({
        user_id: state.user_id,
        platform: state.platform,
        username,
        avatar_url: avatarUrl,
        connected: true,
        connected_at: new Date().toISOString(),
        connection_mode: 'auto',
        access_token: accessToken,
        refresh_token: refreshToken,
        token_expires_at: tokenExpiresAt,
        platform_user_id: platformUserId,
      }, {
        onConflict: 'user_id,platform,platform_user_id',
      });

    if (upsertError) {
      const limit = upsertError.message?.match(/ACCOUNT_LIMIT:(\d+)/)?.[1];
      if (limit) {
        // The app shows a translated message for this code
        throw new Error(`ACCOUNT_LIMIT:${limit}`);
      }
      throw upsertError;
    }

    return Response.redirect(state.redirect_url, 302);
  } catch (err) {
    console.error('OAuth callback error:', err);
    return Response.redirect(withError(state.redirect_url, err.message), 302);
  }
});
