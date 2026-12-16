import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';
import type { Post, PlatformPost, Platform } from '@/types/post';

function toPlatformPost(row: any): PlatformPost {
  return {
    platform: row.platform,
    status: row.status,
    platformPostId: row.platform_post_id ?? undefined,
    errorMessage: row.error_message ?? undefined,
    publishedAt: row.published_at ?? undefined,
    metadata: row.metadata ?? {},
    metrics: row.metrics ?? null,
    metricsUpdatedAt: row.metrics_updated_at ?? null,
  };
}

function toPost(row: any): Post {
  return {
    id: row.id,
    caption: row.caption,
    hashtags: row.hashtags ?? [],
    media: row.media_asset
      ? {
          id: row.media_asset.id,
          url: row.media_asset.url,
          type: row.media_asset.type,
          name: row.media_asset.name,
          size: row.media_asset.size,
          thumbnailUrl: row.media_asset.thumbnail_url ?? undefined,
        }
      : undefined,
    mediaId: row.media_id ?? undefined,
    tagIds: row.tag_ids ?? [],
    extraMediaIds: row.extra_media_ids ?? [],
    createdBy: row.created_by ?? null,
    platformPosts: (row.platform_posts ?? []).map(toPlatformPost),
    scheduledAt: row.scheduled_at ?? undefined,
    createdAt: row.created_at,
    status: row.status,
  };
}

export function usePosts() {
  const wsId = useWorkspaceId();

  return useQuery({
    queryKey: ['posts', wsId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('posts')
        .select(`
          *,
          platform_posts (*),
          media_asset:media_assets!posts_media_id_fkey (*)
        `)
        .eq('user_id', wsId!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []).map(toPost);
    },
    enabled: !!wsId,
  });
}

interface CreatePostInput {
  caption: string;
  hashtags: string[];
  platforms: Platform[];
  scheduledAt?: string;
  mediaId?: string;
  platformMetadata?: Record<string, any>;
}

interface CreatePostResult {
  post: any;
}

export function useCreatePost() {
  const wsId = useWorkspaceId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreatePostInput): Promise<CreatePostResult> => {
      const status = input.scheduledAt ? 'scheduled' : 'publishing';

      const { data: post, error: postError } = await supabase
        .from('posts')
        .insert({
          user_id: wsId!,
          caption: input.caption,
          hashtags: input.hashtags,
          media_id: input.mediaId ?? null,
          scheduled_at: input.scheduledAt ?? null,
          status,
        })
        .select()
        .single();

      if (postError) throw postError;

      const platformRows = [
        ...input.platforms.map((platform) => ({
          post_id: post.id,
          platform,
          status: 'pending' as const,
          metadata: input.platformMetadata?.[platform] ?? {},
        })),
      ];

      if (platformRows.length > 0) {
        const { error: ppError } = await supabase
          .from('platform_posts')
          .insert(platformRows);
        if (ppError) throw ppError;
      }

      // Only call publish edge function if there are auto platforms
      if (!input.scheduledAt && input.platforms.length > 0) {
        supabase.functions.invoke('publish-post', {
          body: { post_id: post.id },
        });
      }

      return { post };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

export interface SavePostInput {
  /** Existing draft or scheduled post to update; omit to create. */
  id?: string;
  caption: string;
  hashtags: string[];
  platforms: Platform[];
  mediaId?: string | null;
  /** Carousel: media after the first one. */
  extraMediaIds?: string[];
  platformMetadata?: Record<string, unknown>;
  /** 'approval' submits a contributor's post for review (it never goes out by itself). */
  mode: 'draft' | 'approval' | 'now' | 'schedule';
  scheduledAt?: string;
  tagIds?: string[];
}

/** Create or update a post as a draft, an immediate publish, or a scheduled post. */
export function useSavePost() {
  const wsId = useWorkspaceId();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: SavePostInput) => {
      const status =
        input.mode === 'draft' ? 'draft' : input.mode === 'approval' ? 'pending_approval' : input.mode === 'schedule' ? 'scheduled' : 'publishing';
      const row = {
        caption: input.caption,
        hashtags: input.hashtags,
        media_id: input.mediaId ?? null,
        extra_media_ids: input.mediaId ? input.extraMediaIds ?? [] : [],
        scheduled_at: input.mode === 'schedule' ? input.scheduledAt ?? null : null,
        status,
        tag_ids: input.tagIds ?? [],
      };

      let postId = input.id;
      if (postId) {
        // Remove channels first: the delete policy only allows it while the post is still a draft/scheduled.
        const { error: delError } = await supabase.from('platform_posts').delete().eq('post_id', postId);
        if (delError) throw delError;
        const { error } = await supabase.from('posts').update(row).eq('id', postId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('posts')
          .insert({ ...row, user_id: wsId! })
          .select('id')
          .single();
        if (error) throw error;
        postId = data.id;
      }

      if (input.platforms.length > 0) {
        const { error } = await supabase.from('platform_posts').insert(
          input.platforms.map((platform) => ({
            post_id: postId,
            platform,
            status: 'pending' as const,
            metadata: input.platformMetadata?.[platform] ?? {},
          }))
        );
        if (error) throw error;
      }

      if (input.mode === 'now' && input.platforms.length > 0) {
        supabase.functions.invoke('publish-post', { body: { post_id: postId } });
      }
      return { id: postId! };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

export function useDeletePost() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (postId: string) => {
      const { error } = await supabase.from('posts').delete().eq('id', postId);
      if (error) throw error;
    },
    onMutate: async (postId) => {
      await queryClient.cancelQueries({ queryKey: ['posts'] });
      const previous = queryClient.getQueryData<Post[]>(['posts']);
      queryClient.setQueryData<Post[]>(['posts'], (old) =>
        old?.filter((p) => p.id !== postId)
      );
      return { previous };
    },
    onError: (_err, _postId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['posts'], context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}
