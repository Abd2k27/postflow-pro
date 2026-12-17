import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';
import i18n from '@/i18n';

export interface Comment {
  id: string;
  text: string;
  author: string;
  avatar?: string;
  created_at: string;
  likes?: number;
  /** Written by the Page / Instagram account / YouTube channel itself */
  own?: boolean;
  /** The comment on the network (YouTube: to reply there) */
  url?: string;
  replies: Comment[];
}

/** Per channel post: its comments, or why they could not be read. */
export type CommentsResult = Record<string, { comments?: Comment[]; error?: 'permission' | 'disconnected' | 'deleted' | 'failed' }>;

async function errorMessage(error: unknown, fallback: string): Promise<string> {
  const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
  return body?.error ?? fallback;
}

/** Comments of these channel posts (platform_posts ids, at most 20), fetched live from Meta / YouTube. */
export function useComments(ids: string[]) {
  const wsId = useWorkspaceId();
  const key = [...ids].sort();
  return useQuery({
    queryKey: ['comments', wsId, key],
    enabled: !!wsId && key.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('community', {
        body: { action: 'list', ids: key.slice(0, 20), workspace_id: wsId },
      });
      if (error) throw new Error(await errorMessage(error, i18n.t('Could not load the comments')));
      return (data as { posts: CommentsResult }).posts;
    },
  });
}

export function useReplyToComment() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { platformPostId: string; commentId: string; message: string }) => {
      const { data, error } = await supabase.functions.invoke('community', {
        body: { action: 'reply', id: v.platformPostId, comment_id: v.commentId, message: v.message, workspace_id: wsId },
      });
      if (error) {
        const code = await errorMessage(error, '');
        throw new Error(
          code === 'permission' || code === 'disconnected'
            ? i18n.t('Reconnect this channel to allow PostFlow Pro to reply to comments.')
            : code || i18n.t('Could not send the reply')
        );
      }
      return data as { id: string };
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['comments'] }),
  });
}
