import { useQueries, useQuery } from '@tanstack/react-query';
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

function creatorInfoQuery(wsId: string | null, accountId?: string) {
  return {
    queryKey: ['tiktok-creator-info', wsId, accountId ?? null],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('get-tiktok-creator-info', {
        body: { workspace_id: wsId, account_id: accountId },
      });
      if (error) throw error;
      return data as TikTokCreatorInfo;
    },
    // TikTok guidelines: fetch the latest creator info each time the post page is rendered
    staleTime: 0,
    refetchOnMount: 'always' as const,
    enabled: !!wsId,
  };
}

/** Creator info of one TikTok account (the workspace's first one when no id is given). */
export function useTikTokCreatorInfo(accountId?: string) {
  const wsId = useWorkspaceId();
  return useQuery(creatorInfoQuery(wsId, accountId));
}

/** Creator info of several TikTok accounts at once, by account id. */
export function useTikTokCreatorInfos(accountIds: string[]) {
  const wsId = useWorkspaceId();
  const results = useQueries({ queries: accountIds.map((id) => creatorInfoQuery(wsId, id)) });
  return new Map(accountIds.map((id, i) => [id, { data: results[i]?.data, isError: !!results[i]?.isError }]));
}
