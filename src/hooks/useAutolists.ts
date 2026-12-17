import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';
import { toMediaAsset } from '@/hooks/useMediaAssets';
import i18n from '@/i18n';
import type { MediaAsset, Platform } from '@/types/post';

/** Networks an autolist can post to on its own (TikTok needs the creator's choices on each post, YouTube a title). */
export const AUTOLIST_PLATFORMS: Platform[] = ['facebook', 'instagram', 'linkedin'];

export interface Autolist {
  id: string;
  name: string;
  accountIds: string[];
  times: string[];
  days: number[];
  timeZone: string;
  repeat: boolean;
  active: boolean;
  feedUrl: string | null;
  lastError: string | null;
  itemCount: number;
}

export interface AutolistItem {
  id: string;
  caption: string;
  media?: MediaAsset;
  source: 'manual' | 'rss';
  position: number;
  timesScheduled: number;
  lastScheduledAt: string | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toAutolist = (r: any): Autolist => ({
  id: r.id,
  name: r.name,
  accountIds: r.account_ids ?? [],
  times: [...(r.times ?? [])].sort(),
  days: r.days ?? [],
  timeZone: r.time_zone,
  repeat: r.repeat,
  active: r.active,
  feedUrl: r.feed_url,
  lastError: r.last_error,
  itemCount: r.autolist_items?.[0]?.count ?? 0,
});

export function useAutolists() {
  const wsId = useWorkspaceId();
  return useQuery({
    queryKey: ['autolists', wsId],
    enabled: !!wsId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('autolists')
        .select('*, autolist_items(count)')
        .eq('user_id', wsId!)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data ?? []).map(toAutolist);
    },
  });
}

export function useAutolistItems(listId: string | undefined) {
  return useQuery({
    queryKey: ['autolist-items', listId],
    enabled: !!listId,
    queryFn: async (): Promise<AutolistItem[]> => {
      const { data, error } = await supabase
        .from('autolist_items')
        .select('*, media:media_assets(*)')
        .eq('autolist_id', listId!)
        .order('position', { ascending: true });
      if (error) throw error;
      return (data ?? []).map((r) => ({
        id: r.id,
        caption: r.caption,
        media: r.media ? toMediaAsset(r.media) : undefined,
        source: r.source,
        position: r.position,
        timesScheduled: r.times_scheduled,
        lastScheduledAt: r.last_scheduled_at,
      }));
    },
  });
}

/** Plans the list's next posts now (also imports its feed), instead of waiting for the next run. */
async function runNow(listId: string) {
  const { error } = await supabase.functions.invoke('run-autolists', { body: { autolist_id: listId } });
  if (error) console.error('run-autolists', error);
}

/** Removes the posts a list planned that have not gone out yet, so they are planned again with its new settings. */
async function clearPlanned(listId: string) {
  const { error } = await supabase
    .from('posts')
    .delete()
    .eq('autolist_id', listId)
    .eq('status', 'scheduled')
    .gt('scheduled_at', new Date().toISOString());
  if (error) throw error;
  const { error: e2 } = await supabase.from('autolists').update({ planned_until: null }).eq('id', listId);
  if (e2) throw e2;
}

const invalidate = (qc: ReturnType<typeof useQueryClient>) => {
  qc.invalidateQueries({ queryKey: ['autolists'] });
  qc.invalidateQueries({ queryKey: ['autolist-items'] });
  qc.invalidateQueries({ queryKey: ['posts'] });
  qc.invalidateQueries({ queryKey: ['stats'] });
};

export interface SaveAutolistInput {
  id?: string;
  name: string;
  accountIds: string[];
  times: string[];
  days: number[];
  repeat: boolean;
  feedUrl: string | null;
}

export function useSaveAutolist() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaveAutolistInput) => {
      if (!input.name.trim()) throw new Error(i18n.t('Give your list a name'));
      if (!input.days.length || !input.times.length) throw new Error(i18n.t('Choose at least one day and one time'));
      const row = {
        name: input.name.trim(),
        account_ids: input.accountIds,
        times: [...new Set(input.times)].sort(),
        days: [...input.days].sort(),
        time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        repeat: input.repeat,
        feed_url: input.feedUrl?.trim() || null,
        updated_at: new Date().toISOString(),
      };
      if (input.id) {
        const { data, error } = await supabase.from('autolists').update(row).eq('id', input.id).select('id, active').single();
        if (error) throw error;
        // New schedule or channels: plan again
        if (data.active) {
          await clearPlanned(input.id);
          await runNow(input.id);
        }
        return input.id;
      }
      const { data, error } = await supabase.from('autolists').insert({ ...row, user_id: wsId! }).select('id').single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: () => invalidate(qc),
  });
}

export function useSetAutolistActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase.from('autolists').update({ active, last_error: null }).eq('id', id);
      if (error) throw error;
      if (active) await runNow(id);
      else await clearPlanned(id);
    },
    onSuccess: () => invalidate(qc),
  });
}

export function useDeleteAutolist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await clearPlanned(id);
      const { error } = await supabase.from('autolists').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidate(qc),
  });
}

export function useSaveAutolistItem() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { listId: string; id?: string; caption: string; mediaId: string | null }) => {
      if (!input.caption.trim() && !input.mediaId) throw new Error(i18n.t('Write a caption or add a media'));
      const row = { caption: input.caption.trim(), media_id: input.mediaId };
      const { error } = input.id
        ? await supabase.from('autolist_items').update(row).eq('id', input.id)
        : await supabase.from('autolist_items').insert({ ...row, autolist_id: input.listId, user_id: wsId!, position: Date.now() / 1000 });
      if (error) throw error;
    },
    onSuccess: () => invalidate(qc),
  });
}

export function useDeleteAutolistItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('autolist_items').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidate(qc),
  });
}

/** Swaps the order of two items. */
export function useSwapAutolistItems() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ([a, b]: [AutolistItem, AutolistItem]) => {
      const r1 = await supabase.from('autolist_items').update({ position: b.position }).eq('id', a.id);
      if (r1.error) throw r1.error;
      const r2 = await supabase.from('autolist_items').update({ position: a.position }).eq('id', b.id);
      if (r2.error) throw r2.error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['autolist-items'] }),
  });
}
