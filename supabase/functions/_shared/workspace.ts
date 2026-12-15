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

export type WorkspaceRole = 'owner' | 'admin' | 'editor' | 'contributor';
export const PUBLISHERS: WorkspaceRole[] = ['owner', 'admin', 'editor'];
export const MANAGERS: WorkspaceRole[] = ['owner', 'admin'];

/** Role of userId in the workspace owned by ownerId, or null when they do not belong to it. */
export async function workspaceRole(admin: Admin, userId: string, ownerId: string | null | undefined): Promise<WorkspaceRole | null> {
  if (!ownerId) return null;
  if (ownerId === userId) return 'owner';
  const { data } = await admin
    .from('workspace_members')
    .select('role')
    .eq('owner_id', ownerId)
    .eq('member_id', userId)
    .maybeSingle();
  return (data?.role as WorkspaceRole | undefined) ?? null;
}

/** Throws unless the caller has one of the given roles in the workspace. */
export async function requireRole(admin: Admin, userId: string, ownerId: string, roles: WorkspaceRole[]): Promise<WorkspaceRole> {
  const role = await workspaceRole(admin, userId, ownerId);
  if (!role || !roles.includes(role)) throw new Error('Your role in this workspace does not allow this action');
  return role;
}
