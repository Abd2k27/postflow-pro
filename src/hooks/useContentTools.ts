import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';
import i18n from '@/i18n';

/* ---------------- Hashtag groups ---------------- */

export interface HashtagGroup {
  id: string;
  name: string;
  hashtags: string[];
}

/** "#a, b  #c" -> ["#a", "#b", "#c"] (deduplicated). */
export function parseHashtags(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/[\s,]+/)) {
    const h = raw.replace(/^#+/, '').trim();
    if (h && !out.some((x) => x.toLowerCase() === `#${h}`.toLowerCase())) out.push(`#${h}`);
  }
  return out;
}

export function useHashtagGroups() {
  const wsId = useWorkspaceId();
  return useQuery({
    queryKey: ['hashtag-groups', wsId],
    queryFn: async () => {
      const { data, error } = await supabase.from('hashtag_groups').select('id, name, hashtags').eq('user_id', wsId!).order('name');
      if (error) throw error;
      return (data ?? []) as HashtagGroup[];
    },
    enabled: !!wsId,
  });
}

export function useSaveHashtagGroup() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id?: string; name: string; hashtags: string[] }) => {
      if (!input.name.trim() || !input.hashtags.length) throw new Error(i18n.t('Add a name and at least one hashtag'));
      const row = { name: input.name.trim(), hashtags: input.hashtags };
      const { error } = input.id
        ? await supabase.from('hashtag_groups').update(row).eq('id', input.id)
        : await supabase.from('hashtag_groups').insert({ ...row, user_id: wsId! });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['hashtag-groups'] }),
  });
}

export function useDeleteHashtagGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('hashtag_groups').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['hashtag-groups'] }),
  });
}

/* ---------------- Short links ---------------- */

export interface ShortLink {
  code: string;
  url: string;
  clicks: number;
  createdAt: string;
}

export const shortUrl = (code: string) => `${window.location.origin}/l/${code}`;
const SHORT_PREFIX = () => `${window.location.origin}/l/`;
const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;

export function useShortLinks() {
  const wsId = useWorkspaceId();
  return useQuery({
    queryKey: ['short-links', wsId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('short_links')
        .select('code, url, clicks, created_at')
        .eq('user_id', wsId!)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []).map((l) => ({ code: l.code, url: l.url, clicks: l.clicks, createdAt: l.created_at })) as ShortLink[];
    },
    enabled: !!wsId,
  });
}

/** Replaces every long link in the text with a tracked short link. Returns the new text and how many links changed. */
export function useShortenLinks() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (text: string) => {
      const urls = [...new Set(text.match(URL_RE) ?? [])].filter((u) => !u.startsWith(SHORT_PREFIX()));
      if (!urls.length) return { text, count: 0 };
      const { data, error } = await supabase
        .from('short_links')
        .insert(urls.map((url) => ({ url, user_id: wsId! })))
        .select('code, url');
      if (error) throw error;
      let next = text;
      for (const row of data ?? []) next = next.split(row.url).join(shortUrl(row.code));
      return { text: next, count: data?.length ?? 0 };
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['short-links'] }),
  });
}

export function useDeleteShortLink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (code: string) => {
      const { error } = await supabase.from('short_links').delete().eq('code', code);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['short-links'] }),
  });
}

/* ---------------- Link in bio ---------------- */

export type BioTheme = 'light' | 'dark' | 'peach' | 'mint' | 'lilac';
export interface BioLink {
  title: string;
  url: string;
}
export interface BioPage {
  slug: string;
  title: string;
  bio: string;
  avatarUrl: string | null;
  theme: BioTheme;
  links: BioLink[];
  published: boolean;
}

export const bioUrl = (slug: string) => `${window.location.origin}/bio/${slug}`;

export function useBioPage() {
  const wsId = useWorkspaceId();
  return useQuery({
    queryKey: ['bio-page', wsId],
    queryFn: async () => {
      const { data, error } = await supabase.from('bio_pages').select('*').eq('user_id', wsId!).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        slug: data.slug,
        title: data.title,
        bio: data.bio,
        avatarUrl: data.avatar_url,
        theme: data.theme,
        links: data.links ?? [],
        published: data.published,
      } as BioPage;
    },
    enabled: !!wsId,
  });
}

export function useSaveBioPage() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (page: BioPage) => {
      const slug = page.slug.trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9_-]{2,29}$/.test(slug)) {
        throw new Error(i18n.t('The address must be 3 to 30 characters: lowercase letters, numbers, - or _.'));
      }
      const links = page.links
        .map((l) => ({ title: l.title.trim(), url: l.url.trim() }))
        .filter((l) => l.title && l.url)
        .map((l) => ({ ...l, url: /^https?:\/\//i.test(l.url) ? l.url : `https://${l.url}` }));
      const { error } = await supabase.from('bio_pages').upsert({
        user_id: wsId!,
        slug,
        title: page.title.trim(),
        bio: page.bio.trim(),
        avatar_url: page.avatarUrl,
        theme: page.theme,
        links,
        published: page.published,
        updated_at: new Date().toISOString(),
      });
      if (error) {
        if (error.code === '23505') throw new Error(i18n.t('This address is already taken. Try another one.'));
        throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bio-page'] }),
  });
}

/* ---------------- Free stock photos (Pexels) ---------------- */

export interface StockPhoto {
  id: number;
  thumb: string;
  src: string;
  alt: string;
  photographer: string;
  photographerUrl: string;
}

export function useStockPhotos(query: string, page = 1) {
  return useQuery({
    queryKey: ['stock-photos', query, page],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('stock-photos', { body: { action: 'search', query, page } });
      if (error) {
        // Surface the function's own message ("not set up yet", "not available")
        const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
        throw new Error(body?.error ? i18n.t(body.error) : i18n.t('The photo library is not available right now.'));
      }
      if (data?.error) throw new Error(data.error);
      return data as { photos: StockPhoto[]; hasMore: boolean };
    },
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/** Downloads a stock photo through our function (Pexels only) so it can be uploaded to the media library. */
export async function downloadStockPhoto(photo: StockPhoto): Promise<File> {
  const { data, error } = await supabase.functions.invoke('stock-photos', { body: { action: 'download', id: photo.id } });
  if (error) throw error;
  const blob = data instanceof Blob ? data : new Blob([data], { type: 'image/jpeg' });
  return new File([blob], `pexels-${photo.id}.jpg`, { type: 'image/jpeg' });
}

/* ---------------- AI Assistant (Gemini) ---------------- */

export type AiAction = 'improve' | 'shorter' | 'casual' | 'professional' | 'emojis' | 'hashtags' | 'adapt' | 'write';
export type AiCreateAction = 'ideas' | 'template' | 'ask';
export interface AiMessage {
  role: 'user' | 'model';
  text: string;
}

/** Ideas, templates and free questions (Create page). Structured answers come back in `data`. */
export function useAiCreate() {
  return useMutation({
    /** context: data of the page the question is asked from, for the assistant to answer from it */
    mutationFn: async (input: { action: AiCreateAction; text: string; history?: AiMessage[]; context?: string }) => {
      const { data, error } = await supabase.functions.invoke('ai-assist', { body: input });
      if (error) {
        const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
        throw new Error(body?.error ? i18n.t(body.error) : i18n.t('The AI Assistant is not available right now.'));
      }
      return data as { text?: string; data?: unknown; remaining: number };
    },
  });
}

export function useAiAssist() {
  return useMutation({
    mutationFn: async (input: { action: AiAction; text: string; platform?: string }) => {
      const { data, error } = await supabase.functions.invoke('ai-assist', { body: input });
      if (error) {
        const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
        throw new Error(body?.error ? i18n.t(body.error) : i18n.t('The AI Assistant is not available right now.'));
      }
      return data as { text: string; remaining: number };
    },
  });
}
