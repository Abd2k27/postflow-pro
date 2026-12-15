import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentWorkspace, type WorkspaceRole } from '@/contexts/WorkspaceContext';
import { supabase } from '@/lib/supabase';

export interface TeamMember {
  userId: string;
  name: string;
  email: string;
  role: WorkspaceRole;
  joinedAt: string;
}

export type MemberRole = Exclude<WorkspaceRole, 'owner'>;

export interface TeamInvite {
  token: string;
  role: MemberRole;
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

/** Pending invite links of the active workspace (owner and admins). */
export function useInvites(enabled = true) {
  const { workspaceId } = useCurrentWorkspace();
  return useQuery({
    queryKey: ['workspace-invites', workspaceId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('workspace_invites')
        .select('token, role, created_at, expires_at')
        .eq('owner_id', workspaceId!)
        .is('accepted_at', null)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []).map((i) => ({ token: i.token, role: i.role, createdAt: i.created_at, expiresAt: i.expires_at })) as TeamInvite[];
    },
    enabled: !!workspaceId && enabled,
  });
}

export function useCreateInvite() {
  const { workspaceId } = useCurrentWorkspace();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (role: MemberRole) => {
      const { data, error } = await supabase
        .from('workspace_invites')
        .insert({ owner_id: workspaceId!, role })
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

/** Owner / admins change a member's role (not their own). */
export function useChangeRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ ownerId, memberId, role }: { ownerId: string; memberId: string; role: MemberRole }) => {
      const { data, error } = await supabase
        .from('workspace_members')
        .update({ role })
        .eq('owner_id', ownerId)
        .eq('member_id', memberId)
        .select('member_id');
      if (error) throw error;
      if (!data?.length) throw new Error('Not allowed');
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['workspace-members'] }),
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

/** Display names of the active workspace's members, by user id (for "submitted by …"). */
export function useMemberNames() {
  const { workspaceId } = useCurrentWorkspace();
  const { data } = useWorkspaceMembers(workspaceId);
  return useMemo(() => new Map((data ?? []).map((m) => [m.userId, m.name || m.email])), [data]);
}
