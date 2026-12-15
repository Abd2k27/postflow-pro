import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import i18n from '@/i18n';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';
import type { MediaAsset } from '@/types/post';
import { toMediaAsset } from '@/hooks/useMediaAssets';

/* ---------------- Ideas ---------------- */

export type IdeaStatus = 'unassigned' | 'todo' | 'in_progress' | 'done';

export const IDEA_COLUMNS: { id: IdeaStatus; label: string }[] = [
  { id: 'unassigned', label: 'Unassigned' },
  { id: 'todo', label: 'To Do' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'done', label: 'Done' },
];

export interface Idea {
  id: string;
  title: string;
  body: string;
  status: IdeaStatus;
  position: number;
  mediaId: string | null;
  media?: MediaAsset;
  sourceUrl: string | null;
  tagIds: string[];
  createdAt: string;
  updatedAt: string;
}

interface IdeaRow {
  id: string;
  title: string;
  body: string;
  status: IdeaStatus;
  position: number;
  media_id: string | null;
  source_url: string | null;
  tag_ids: string[] | null;
  created_at: string;
  updated_at: string;
  media_assets?: Record<string, unknown> | null;
}

function toIdea(row: IdeaRow): Idea {
  const m = row.media_assets;
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    status: row.status,
    position: row.position,
    mediaId: row.media_id,
    media: m ? (toMediaAsset(m) as MediaAsset) : undefined,
    sourceUrl: row.source_url,
    tagIds: row.tag_ids ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function useIdeas() {
  const wsId = useWorkspaceId();
  return useQuery({
    queryKey: ['ideas', wsId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ideas')
        .select('*, media_assets(*)')
        .order('position', { ascending: true })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data as IdeaRow[]).map(toIdea);
    },
    enabled: !!wsId,
  });
}

export interface SaveIdeaInput {
  id?: string;
  title?: string;
  body?: string;
  status?: IdeaStatus;
  position?: number;
  mediaId?: string | null;
  sourceUrl?: string | null;
  tagIds?: string[];
}

export function useSaveIdea() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaveIdeaInput) => {
      const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (input.title !== undefined) row.title = input.title;
      if (input.body !== undefined) row.body = input.body;
      if (input.status !== undefined) row.status = input.status;
      if (input.position !== undefined) row.position = input.position;
      if (input.mediaId !== undefined) row.media_id = input.mediaId;
      if (input.sourceUrl !== undefined) row.source_url = input.sourceUrl;
      if (input.tagIds !== undefined) row.tag_ids = input.tagIds;
      if (input.id) {
        const { error } = await supabase.from('ideas').update(row).eq('id', input.id);
        if (error) throw error;
        return input.id;
      }
      const { data, error } = await supabase
        .from('ideas')
        .insert({ ...row, user_id: wsId!, position: input.position ?? -Date.now() })
        .select('id')
        .single();
      if (error) throw error;
      return data.id as string;
    },
    // Optimistic move so drag & drop feels instant.
    onMutate: async (input) => {
      if (!input.id) return;
      await qc.cancelQueries({ queryKey: ['ideas'] });
      const key = ['ideas', wsId];
      const previous = qc.getQueryData<Idea[]>(key);
      qc.setQueryData<Idea[]>(key, (old) =>
        old?.map((i) =>
          i.id === input.id
            ? {
                ...i,
                ...(input.title !== undefined && { title: input.title }),
                ...(input.body !== undefined && { body: input.body }),
                ...(input.status !== undefined && { status: input.status }),
                ...(input.position !== undefined && { position: input.position }),
              }
            : i
        )
      );
      return { previous, key };
    },
    onError: (_e, _i, ctx) => {
      if (ctx?.previous) qc.setQueryData(ctx.key, ctx.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['ideas'] }),
  });
}

export function useDeleteIdea() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('ideas').delete().eq('id', id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['ideas'] }),
  });
}

/* ---------------- Templates ---------------- */

export interface UserTemplate {
  id: string;
  title: string;
  body: string;
  category: string;
  createdAt: string;
}

export function useUserTemplates() {
  const wsId = useWorkspaceId();
  return useQuery({
    queryKey: ['post-templates', wsId],
    queryFn: async () => {
      const { data, error } = await supabase.from('post_templates').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []).map(
        (r: { id: string; title: string; body: string; category: string; created_at: string }): UserTemplate => ({
          id: r.id,
          title: r.title,
          body: r.body,
          category: r.category,
          createdAt: r.created_at,
        })
      );
    },
    enabled: !!wsId,
  });
}

export function useSaveTemplate() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { title: string; body: string; category?: string }) => {
      const { error } = await supabase.from('post_templates').insert({
        user_id: wsId!,
        title: input.title,
        body: input.body,
        category: input.category || 'My templates',
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['post-templates'] }),
  });
}

export function useDeleteTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('post_templates').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['post-templates'] }),
  });
}

/* ---------------- Feeds ---------------- */

export interface ContentFeed {
  id: string;
  url: string;
  title: string;
  siteUrl: string | null;
}

export interface FeedItem {
  title: string;
  link: string;
  summary: string;
  image: string | null;
  publishedAt: string | null;
}

interface FeedResponse {
  title: string;
  siteUrl: string;
  items: FeedItem[];
}

async function fetchFeed(url: string): Promise<FeedResponse> {
  const { data, error } = await supabase.functions.invoke('fetch-feed', { body: { url } });
  if (error) {
    // Surface the function's own message ("No RSS feed found…") rather than a generic HTTP error.
    const ctx = (error as { context?: Response }).context;
    const body = ctx ? await ctx.json().catch(() => null) : null;
    throw new Error(body?.error ?? error.message);
  }
  if (data?.error) throw new Error(data.error);
  return data as FeedResponse;
}

export function useFeeds() {
  const wsId = useWorkspaceId();
  return useQuery({
    queryKey: ['content-feeds', wsId],
    queryFn: async () => {
      const { data, error } = await supabase.from('content_feeds').select('*').order('created_at', { ascending: true });
      if (error) throw error;
      return (data ?? []).map(
        (r: { id: string; url: string; title: string; site_url: string | null }): ContentFeed => ({
          id: r.id,
          url: r.url,
          title: r.title,
          siteUrl: r.site_url,
        })
      );
    },
    enabled: !!wsId,
  });
}

export function useFeedItems(url: string | null) {
  return useQuery({
    queryKey: ['feed-items', url],
    queryFn: () => fetchFeed(url!),
    enabled: !!url,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
}

export function useAddFeed() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (rawUrl: string) => {
      const url = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
      const feed = await fetchFeed(url); // validates it is a real feed before saving
      const { error } = await supabase.from('content_feeds').insert({
        user_id: wsId!,
        url,
        title: feed.title || new URL(url).hostname,
        site_url: feed.siteUrl || null,
      });
      if (error) {
        if (error.code === '23505') throw new Error(i18n.t('You already follow this feed'));
        throw error;
      }
      qc.setQueryData(['feed-items', url], feed);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['content-feeds'] }),
  });
}

export function useRemoveFeed() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('content_feeds').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['content-feeds'] }),
  });
}
