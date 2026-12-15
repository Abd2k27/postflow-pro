import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';

/**
 * A workspace is identified by its owner's user id: every shared row (posts, channels, media…)
 * carries the owner's id in user_id. Members invited to a workspace work on the owner's data.
 */
export type WorkspaceRole = 'owner' | 'admin' | 'editor' | 'contributor';

/** What the current role allows. The database and edge functions enforce the same rules. */
export interface WorkspacePermissions {
  /** Schedule, publish and approve posts (contributors submit for approval instead). */
  publish: boolean;
  /** Connect / disconnect channels. */
  manageChannels: boolean;
  /** Invite people, change roles, remove members. */
  manageTeam: boolean;
}

export function permissionsFor(role: WorkspaceRole | undefined): WorkspacePermissions {
  const r = role ?? 'owner';
  return {
    publish: r !== 'contributor',
    manageChannels: r === 'owner' || r === 'admin',
    manageTeam: r === 'owner' || r === 'admin',
  };
}

export interface WorkspaceSummary {
  ownerId: string;
  name: string;
  role: WorkspaceRole;
  isOwner: boolean;
}

interface WorkspaceContextValue {
  /** Owner id of the active workspace (null while signed out). */
  workspaceId: string | null;
  current: WorkspaceSummary | null;
  workspaces: WorkspaceSummary[];
  role: WorkspaceRole;
  can: WorkspacePermissions;
  switchWorkspace: (ownerId: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

const storageKey = (userId: string) => `pf:workspace:${userId}`;

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    setSelected(user ? localStorage.getItem(storageKey(user.id)) ?? user.id : null);
  }, [user]);

  const { data: workspaces = [] } = useQuery({
    queryKey: ['workspaces', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_my_workspaces');
      if (error) throw error;
      return (data ?? []).map(
        (w: { owner_id: string; name: string | null; role: WorkspaceSummary['role']; is_owner: boolean }) => ({
          ownerId: w.owner_id,
          name: w.name ?? '',
          role: w.role,
          isOwner: w.is_owner,
        })
      ) as WorkspaceSummary[];
    },
    enabled: !!user,
  });

  // Fall back to the user's own workspace if the stored one is gone (left or removed).
  const known = workspaces.length === 0 || workspaces.some((w) => w.ownerId === selected);
  const workspaceId = user ? (known ? selected ?? user.id : user.id) : null;

  const switchWorkspace = useCallback(
    (ownerId: string) => {
      if (!user) return;
      localStorage.setItem(storageKey(user.id), ownerId);
      setSelected(ownerId);
    },
    [user]
  );

  const value = useMemo(() => {
    const current = workspaces.find((w) => w.ownerId === workspaceId) ?? null;
    // Until the list loads, assume the user's own workspace (owner).
    const role: WorkspaceRole = current?.role ?? (workspaceId === user?.id ? 'owner' : 'contributor');
    return { workspaceId, workspaces, current, role, can: permissionsFor(role), switchWorkspace };
  },
    [workspaceId, workspaces, switchWorkspace, user?.id]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCurrentWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useCurrentWorkspace must be used within WorkspaceProvider');
  return ctx;
}

/** Owner id of the active workspace: use it for every shared row (user_id) and storage path. */
// eslint-disable-next-line react-refresh/only-export-components
export function useWorkspaceId() {
  return useCurrentWorkspace().workspaceId;
}
