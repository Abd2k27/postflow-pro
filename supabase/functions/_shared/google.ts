// Google (YouTube) OAuth.

/**
 * Redirect URI registered in Google Cloud: our own domain (Netlify proxies /oauth/callback to
 * the oauth-callback function), so Google's consent screen shows a domain we can verify.
 * GOOGLE_REDIRECT_URI overrides it (e.g. the direct Supabase URL).
 */
export const googleRedirectUri = () =>
  Deno.env.get('GOOGLE_REDIRECT_URI') ?? `${Deno.env.get('APP_URL')}/oauth/callback`;

/**
 * A valid access token for a YouTube account. Google access tokens last one hour and the
 * refresh-tokens cron runs every 6 hours, so refresh here when the token is expired or about to.
 */
export async function freshGoogleToken(admin: any, account: any): Promise<string> {
  const expiresAt = account.token_expires_at ? new Date(account.token_expires_at).getTime() : 0;
  if (account.access_token && expiresAt - Date.now() > 5 * 60_000) return account.access_token;
  if (!account.refresh_token) return account.access_token;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: Deno.env.get('GOOGLE_CLIENT_ID')!,
      client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET')!,
      grant_type: 'refresh_token',
      refresh_token: account.refresh_token,
    }),
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    // invalid_grant: the user revoked access or the refresh token expired
    throw new Error('YouTube access expired. Reconnect the channel in Channels, then retry.');
  }
  await admin
    .from('social_accounts')
    .update({
      access_token: data.access_token,
      token_expires_at: new Date(Date.now() + data.expires_in * 1000).toISOString(),
    })
    .eq('id', account.id);
  return data.access_token;
}
