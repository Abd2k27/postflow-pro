// Several accounts per network: find the right one for a workspace.
// deno-lint-ignore no-explicit-any
type Admin = any;

/**
 * The connected account of a workspace: by id when given (it must belong to the workspace),
 * else the first connected account of that network (older posts and clients).
 */
export async function findAccount(
  admin: Admin,
  ownerId: string,
  platform: string,
  accountId?: string | null,
  // deno-lint-ignore no-explicit-any
): Promise<any | null> {
  let q = admin
    .from('social_accounts')
    .select('*')
    .eq('user_id', ownerId)
    .eq('platform', platform)
    .eq('connected', true);
  if (accountId) q = q.eq('id', accountId);
  const { data } = await q.order('connected_at', { ascending: true }).limit(1);
  return data?.[0] ?? null;
}
