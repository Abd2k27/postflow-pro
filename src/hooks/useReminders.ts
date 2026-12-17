import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';
import { usePosts } from '@/hooks/usePosts';
import type { Platform, Post } from '@/types/post';

/** Posts with at least one channel waiting to be published by hand (publish reminders). */
export function useAwaitingPosts(): Post[] {
  const { data: posts } = usePosts();
  return (posts ?? [])
    .filter((p) => p.platformPosts.some((pp) => pp.status === 'awaiting_confirmation'))
    .sort((a, b) => (a.scheduledAt ?? a.createdAt).localeCompare(b.scheduledAt ?? b.createdAt));
}

async function invokeReminders<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('reminders', { body });
  if (error) {
    // The function's own message (e.g. ACCOUNT_LIMIT) is in the response body
    const ctx = (error as { context?: Response }).context;
    const msg = ctx ? await ctx.json().then((b) => b?.error).catch(() => null) : null;
    throw new Error(msg || error.message);
  }
  return data as T;
}

/** Adds a channel PostFlow Pro reminds you to publish to (no API access needed). */
export function useAddReminderAccount() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { platform: Platform; username: string }) =>
      invokeReminders<{ id: string }>({ action: 'add_account', workspace_id: wsId, ...input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['accounts'] }),
  });
}

/** Marks a channel post published by hand. */
export function useConfirmPublished() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (platformPostId: string) => invokeReminders<{ status: string }>({ action: 'confirm', id: platformPostId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['posts'] });
      qc.invalidateQueries({ queryKey: ['post'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}
