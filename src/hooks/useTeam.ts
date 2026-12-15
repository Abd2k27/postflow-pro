import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';

export interface TeamMember {
  userId: string;
  name: string;
  email: string;
  role: 'owner' | 'admin' | 'member';
  joinedAt: string;
}

export interface TeamInvite {
  token: string;
  createdAt: string;
  expiresAt: string;
}

export const inviteUrl = (token: string) => `${window.location.origin}/join/${token}`;

export function useWorkspaceMembers(ownerId: string | null) {
  return useQuery({
    queryKey: ['workspace-members', ownerId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_workspace_members', { p_owner: ownerId });
      if (error) throw error;
      return (data ?? []).map(
        (m: { user_id: string; name: string | null; email: string | null; role: TeamMember['role']; joined_at: string }) => ({
          userId: m.user_id,
          name: m.name ?? '',
          email: m.email ?? '',
          role: m.role,
          joinedAt: m.joined_at,
        })
      ) as TeamMember[];
    },
    enabled: !!ownerId,
  });
}

/** Pending invite links of the signed-in user's own workspace. */
export function useInvites() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['workspace-invites', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('workspace_invites')
        .select('token, created_at, expires_at')
        .eq('owner_id', user!.id)
        .is('accepted_at', null)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []).map((i) => ({ token: i.token, createdAt: i.created_at, expiresAt: i.expires_at })) as TeamInvite[];
    },
    enabled: !!user,
  });
}

export function useCreateInvite() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase
        .from('workspace_invites')
        .insert({ owner_id: user!.id })
        .select('token')
        .single();
      if (error) throw error;
      return data.token as string;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['workspace-invites'] }),
  });
}

export function useRevokeInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (token: string) => {
      const { error } = await supabase.from('workspace_invites').delete().eq('token', token);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['workspace-invites'] }),
  });
}

/** The owner removes a member, or a member leaves (memberId = themselves). */
export function useRemoveMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ ownerId, memberId }: { ownerId: string; memberId: string }) => {
      const { error } = await supabase.from('workspace_members').delete().eq('owner_id', ownerId).eq('member_id', memberId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workspace-members'] });
      qc.invalidateQueries({ queryKey: ['workspaces'] });
    },
  });
}
