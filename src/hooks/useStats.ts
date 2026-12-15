import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';
import type { DashboardStats } from '@/types/post';

export function useStats() {
  const wsId = useWorkspaceId();

  return useQuery({
    queryKey: ['stats', wsId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_dashboard_stats', {
        p_user_id: wsId!,
      });
      if (error) throw error;
      const raw = data as any;
      return {
        totalPosts: raw.total_posts ?? 0,
        successfulPosts: raw.successful_posts ?? 0,
        failedPosts: raw.failed_posts ?? 0,
        scheduledPosts: raw.scheduled_posts ?? 0,
      } as DashboardStats;
    },
    enabled: !!wsId,
  });
}
