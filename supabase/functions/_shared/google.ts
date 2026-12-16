// Google (YouTube) OAuth.

/**
 * Redirect URI registered in Google Cloud: our own domain (Netlify proxies /oauth/callback to
 * the oauth-callback function), so Google's consent screen shows a domain we can verify.
 * GOOGLE_REDIRECT_URI overrides it (e.g. the direct Supabase URL).
 */
export const googleRedirectUri = () =>
  Deno.env.get('GOOGLE_REDIRECT_URI') ?? `${Deno.env.get('APP_URL')}/oauth/callback`;
