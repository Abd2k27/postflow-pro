import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';
import type { Platform, SocialAccount } from '@/types/post';

/** Channels whose follower count we read every day (TikTok needs user.info.stats, LinkedIn profiles have none). */
export const FOLLOWER_PLATFORMS: Platform[] = ['facebook', 'instagram', 'youtube'];

export interface FollowerPoint {
  day: string;
  followers: number;
}

const today = () => new Date().toISOString().slice(0, 10);

/** Daily follower counts of the workspace's channels over the last `days` days, by account id. */
export function useFollowerCounts(days: number, accounts: SocialAccount[]) {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  const asked = useRef<string | null>(null);
  const query = useQuery({
    queryKey: ['follower-counts', wsId, days],
    enabled: !!wsId,
    queryFn: async () => {
      const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
      const { data, error } = await supabase
        .from('follower_counts')
        .select('account_id, day, followers')
        .eq('user_id', wsId!)
        .gte('day', since)
        .order('day', { ascending: true });
      if (error) throw error;
      const byAccount = new Map<string, FollowerPoint[]>();
      for (const r of data ?? []) byAccount.set(r.account_id, [...(byAccount.get(r.account_id) ?? []), { day: r.day, followers: r.followers }]);
      return byAccount;
    },
  });

  // A channel without today's count (just connected, or the daily run has not passed yet): take it now, once per visit
  useEffect(() => {
    if (!wsId || !query.data || asked.current === wsId) return;
    const missing = accounts.some(
      (a) => a.connected && FOLLOWER_PLATFORMS.includes(a.platform) && query.data.get(a.id)?.at(-1)?.day !== today()
    );
    if (!missing) return;
    asked.current = wsId;
    supabase.functions
      .invoke('snapshot-followers', { body: { workspace_id: wsId } })
      .then(({ data }) => data?.saved && qc.invalidateQueries({ queryKey: ['follower-counts'] }));
  }, [wsId, query.data, accounts, qc]);

  return query;
}

export interface ChannelGrowth {
  account: SocialAccount;
  points: FollowerPoint[];
  current: number;
  change: number;
  since: string;
}

/** Current followers and change over the period, from the daily counts. */
export function growthByChannel(accounts: SocialAccount[], counts: Map<string, FollowerPoint[]> | undefined): ChannelGrowth[] {
  return accounts
    .map((account) => {
      const points = counts?.get(account.id) ?? [];
      if (!points.length) return null;
      return {
        account,
        points,
        current: points[points.length - 1].followers,
        change: points[points.length - 1].followers - points[0].followers,
        since: points[0].day,
      };
    })
    .filter((g): g is ChannelGrowth => g !== null);
}

