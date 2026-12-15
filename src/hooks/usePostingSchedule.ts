import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, isSameMinute, setHours, setMinutes, startOfDay } from 'date-fns';
import { supabase } from '@/lib/supabase';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';
import type { Post } from '@/types/post';

export interface PostingSchedule {
  times: string[]; // "HH:mm", local time
  days: number[]; // 0 = Sunday … 6 = Saturday
}

export const DEFAULT_SCHEDULE: PostingSchedule = {
  times: ['09:00', '13:00', '17:00'],
  days: [0, 1, 2, 3, 4, 5, 6],
};

export function usePostingSchedule() {
  const wsId = useWorkspaceId();
  return useQuery({
    queryKey: ['posting-schedule', wsId],
    queryFn: async (): Promise<PostingSchedule> => {
      const { data, error } = await supabase
        .from('posting_schedules')
        .select('times, days')
        .eq('user_id', wsId!)
        .maybeSingle();
      if (error) throw error;
      if (!data) return DEFAULT_SCHEDULE;
      return { times: [...data.times].sort(), days: data.days };
    },
    enabled: !!wsId,
  });
}

export function useSavePostingSchedule() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (schedule: PostingSchedule) => {
      const { error } = await supabase.from('posting_schedules').upsert({
        user_id: wsId!,
        times: [...new Set(schedule.times)].sort(),
        days: schedule.days,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['posting-schedule'] }),
  });
}

/** All slot datetimes for a given day. */
export function slotsForDay(day: Date, schedule: PostingSchedule): Date[] {
  if (!schedule.days.includes(day.getDay())) return [];
  return schedule.times.map((t) => {
    const [h, m] = t.split(':').map(Number);
    return setMinutes(setHours(startOfDay(day), h), m);
  });
}

/** First future slot (≥ 5 min from now) that no queued post already occupies. */
export function nextAvailableSlot(schedule: PostingSchedule, posts: Post[], from = new Date()): Date | null {
  const minTime = from.getTime() + 5 * 60 * 1000;
  const taken = posts
    .filter((p) => p.status === 'scheduled' && p.scheduledAt)
    .map((p) => new Date(p.scheduledAt!));
  for (let i = 0; i < 60; i++) {
    for (const slot of slotsForDay(addDays(from, i), schedule)) {
      if (slot.getTime() < minTime) continue;
      if (taken.some((t) => isSameMinute(t, slot))) continue;
      return slot;
    }
  }
  return null;
}
