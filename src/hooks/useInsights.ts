import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';
import i18n from '@/i18n';
import type { Platform, Post, PostMetrics } from '@/types/post';

/** Channels whose likes / comments we can read (TikTok: once its video.list permission is granted). */
export const INSIGHT_PLATFORMS: Platform[] = ['facebook', 'instagram', 'tiktok', 'youtube'];

export const interactions = (m?: PostMetrics | null) => (m ? m.likes + m.comments + (m.shares ?? 0) : 0);

/** Sum of a post's metrics over all its channels (null when none were fetched yet). */
export function postMetrics(post: Post): PostMetrics | null {
  const all = post.platformPosts.map((pp) => pp.metrics).filter((m): m is PostMetrics => !!m);
  if (!all.length) return null;
  // Reach / views only when at least one channel gave them
  const sum = (k: 'reach' | 'views') => (all.some((m) => m[k] !== undefined) ? all.reduce((a, m) => a + (m[k] ?? 0), 0) : undefined);
  return {
    ...all.reduce((a, m) => ({ likes: a.likes + m.likes, comments: a.comments + m.comments, shares: (a.shares ?? 0) + (m.shares ?? 0) }), {
      likes: 0,
      comments: 0,
      shares: 0,
    }),
    reach: sum('reach'),
    views: sum('views'),
  };
}

/** Ask the server to fetch fresh numbers for the current workspace. */
export function useRefreshMetrics() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke('refresh-metrics', { body: { workspace_id: wsId } });
      if (error) {
        const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
        throw new Error(body?.error ?? i18n.t('Could not refresh the statistics'));
      }
      return data as { updated: number; skipped: number };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['posts'] });
      qc.invalidateQueries({ queryKey: ['post'] });
    },
  });
}
