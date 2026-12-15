import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';
import type { SocialAccount } from '@/types/post';

function toSocialAccount(row: any): SocialAccount {
  return {
    id: row.id,
    platform: row.platform,
    username: row.username ?? '',
    avatarUrl: row.avatar_url ?? '',
    connected: row.connected,
    connectedAt: row.connected_at,
    connectionMode: row.connection_mode ?? 'auto',
  };
}

export function useAccounts() {
  const wsId = useWorkspaceId();

  return useQuery({
    queryKey: ['accounts', wsId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('social_accounts')
        // Never select token columns: members of a workspace must not read them.
        .select('id, user_id, platform, username, avatar_url, connected, connected_at, connection_mode')
        .eq('user_id', wsId!)
        .eq('connection_mode', 'auto')
        .order('platform');
      if (error) throw error;
      return (data ?? []).map(toSocialAccount);
    },
    enabled: !!wsId,
  });
}

