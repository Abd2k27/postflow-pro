import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';

export interface TikTokCreatorInfo {
  creator_nickname: string;
  creator_avatar_url: string;
  daily_user_posting_limit: {
    max_posts: number;
    remaining_posts: number;
  };
  privacy_level_options: string[];
  comment_disabled: boolean;
  duet_disabled: boolean;
  stitch_disabled: boolean;
  max_video_post_duration_sec: number;
}

export function useTikTokCreatorInfo() {
  const wsId = useWorkspaceId();
  return useQuery({
    queryKey: ['tiktok-creator-info', wsId],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('get-tiktok-creator-info', { body: { workspace_id: wsId } });
      if (error) throw error;
      return data as TikTokCreatorInfo;
    },
    // TikTok guidelines: fetch the latest creator info each time the post page is rendered
    staleTime: 0,
    refetchOnMount: 'always',
  });
}
