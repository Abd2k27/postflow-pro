import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';
import { PLATFORM_CONFIG, type SocialAccount } from '@/types/post';
import { channelLabel } from '@/lib/channels';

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
        .in('connection_mode', ['auto', 'reminder'])
        .order('platform');
      if (error) throw error;
      return (data ?? []).map(toSocialAccount);
    },
    enabled: !!wsId,
  });
}


/** "TikTok · @name" for a channel post (falls back to the network name). */
export function useChannelLabel() {
  const { data: accounts } = useAccounts();
  return (pp: { platform: SocialAccount['platform']; accountId?: string | null }) => {
    const a = accounts?.find((x) => x.id === pp.accountId);
    return a ? channelLabel(a) : PLATFORM_CONFIG[pp.platform].label;
  };
}
