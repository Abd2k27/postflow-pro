import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';
import i18n from '@/i18n';
import type { AccentId, Background, ThemeMode } from '@/lib/theme';

/* ---------------- Tags ---------------- */

export const TAG_COLORS = {
  sky: 'bg-pastel-sky text-sky-900',
  lilac: 'bg-pastel-lilac text-violet-900',
  mint: 'bg-pastel-mint text-emerald-900',
  sun: 'bg-pastel-sun text-amber-900',
  peach: 'bg-pastel-peach text-orange-900',
  teal: 'bg-pastel-teal text-teal-900',
} as const;
export type TagColor = keyof typeof TAG_COLORS;

export interface Tag {
  id: string;
  name: string;
  color: TagColor;
}

export function useTags() {
  const wsId = useWorkspaceId();
  return useQuery({
    queryKey: ['tags', wsId],
    queryFn: async () => {
      const { data, error } = await supabase.from('tags').select('id, name, color').order('name');
      if (error) throw error;
      return (data ?? []).map((t) => ({ ...t, color: (t.color in TAG_COLORS ? t.color : 'sky') as TagColor })) as Tag[];
    },
    enabled: !!wsId,
  });
}

export function useSaveTag() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id?: string; name: string; color: TagColor }) => {
      const name = input.name.trim();
      if (!name) throw new Error(i18n.t('Give the tag a name'));
      const query = input.id
        ? supabase.from('tags').update({ name, color: input.color }).eq('id', input.id).select('id, name, color').single()
        : supabase.from('tags').insert({ user_id: wsId!, name, color: input.color }).select('id, name, color').single();
      const { data, error } = await query;
      if (error) {
        if (error.code === '23505') throw new Error(i18n.t('A tag with this name already exists'));
        throw error;
      }
      return data as Tag;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tags'] }),
  });
}

export function useDeleteTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('tags').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tags'] }),
  });
}

/* ---------------- Snippets ---------------- */

export interface Snippet {
  id: string;
  name: string;
  body: string;
}

export function useSnippets() {
  const wsId = useWorkspaceId();
  return useQuery({
    queryKey: ['snippets', wsId],
    queryFn: async () => {
      const { data, error } = await supabase.from('snippets').select('id, name, body').order('name');
      if (error) throw error;
      return (data ?? []) as Snippet[];
    },
    enabled: !!wsId,
  });
}

export function useSaveSnippet() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id?: string; name: string; body: string }) => {
      if (!input.name.trim() || !input.body.trim()) throw new Error(i18n.t('Add a name and some text'));
      const row = { name: input.name.trim(), body: input.body };
      const { error } = input.id
        ? await supabase.from('snippets').update(row).eq('id', input.id)
        : await supabase.from('snippets').insert({ ...row, user_id: wsId! });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['snippets'] }),
  });
}

export function useDeleteSnippet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('snippets').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['snippets'] }),
  });
}

/* ---------------- Preferences ---------------- */

export type GoalId = 'posts' | 'days' | 'interactions' | 'views';
/** Weekly targets; 0 or missing = not tracked */
export type Goals = Partial<Record<GoalId, number>>;

export interface Preferences {
  timeFormat: '24h' | '12h';
  weekStartsOn: 0 | 1;
  landingPage: '/dashboard' | '/history' | '/create';
  defaultPostingAction: 'queue' | 'now' | 'custom';
  language?: 'en' | 'fr';
  theme?: ThemeMode;
  accent?: AccentId;
  background?: Background;
  goals?: Goals;
}

export const DEFAULT_PREFERENCES: Preferences = {
  timeFormat: '24h',
  weekStartsOn: 1,
  landingPage: '/dashboard',
  defaultPostingAction: 'queue',
};

export function usePreferences() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ['preferences', user?.id],
    queryFn: async (): Promise<Preferences> => {
      const { data, error } = await supabase.from('profiles').select('preferences').eq('id', user!.id).maybeSingle();
      if (error) throw error;
      return { ...DEFAULT_PREFERENCES, ...((data?.preferences as Partial<Preferences>) ?? {}) };
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });
  const prefs = query.data ?? DEFAULT_PREFERENCES;
  return {
    ...query,
    prefs,
    /** date-fns pattern for times of day, following the user's 12/24h choice. */
    timeFmt: prefs.timeFormat === '12h' ? 'h:mm a' : 'HH:mm',
  };
}

export function useSavePreferences() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Preferences>) => {
      const current = qc.getQueryData<Preferences>(['preferences', user?.id]) ?? DEFAULT_PREFERENCES;
      const next = { ...current, ...patch };
      const { error } = await supabase.from('profiles').update({ preferences: next }).eq('id', user!.id);
      if (error) throw error;
      return next;
    },
    onMutate: (patch) => {
      const previous = qc.getQueryData<Preferences>(['preferences', user?.id]);
      qc.setQueryData(['preferences', user?.id], { ...DEFAULT_PREFERENCES, ...previous, ...patch });
      return { previous };
    },
    onError: (_e, _patch, ctx) => {
      if (ctx?.previous) qc.setQueryData(['preferences', user?.id], ctx.previous);
    },
    onSuccess: (next) => qc.setQueryData(['preferences', user?.id], next),
  });
}
