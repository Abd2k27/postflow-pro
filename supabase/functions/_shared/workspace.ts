// Team workspaces: a workspace is identified by its owner's user id (the user_id of every shared row).
// Members listed in workspace_members may act on the owner's data. Call with a service-role client.
// deno-lint-ignore no-explicit-any
type Admin = any;

export async function canAccessWorkspace(admin: Admin, userId: string, ownerId: string | null | undefined): Promise<boolean> {
  if (!ownerId) return false;
  if (ownerId === userId) return true;
  const { data } = await admin
    .from('workspace_members')
    .select('owner_id')
    .eq('owner_id', ownerId)
    .eq('member_id', userId)
    .maybeSingle();
  return !!data;
}

/** The workspace a request acts on: the requested one if the caller belongs to it, else the caller's own. */
export async function resolveWorkspace(admin: Admin, userId: string, requested: unknown): Promise<string> {
  if (typeof requested !== 'string' || !requested || requested === userId) return userId;
  if (await canAccessWorkspace(admin, userId, requested)) return requested;
  throw new Error('Forbidden');
}
