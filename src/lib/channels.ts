import { PLATFORM_CONFIG, type SocialAccount } from '@/types/post';

/** The account's name as stored: "@name" for TikTok / Instagram / X, the Page name for Facebook. */
export const handle = (username?: string) => username ?? '';

/** "TikTok · @name", "Facebook · Page name" */
export function channelLabel(a: Pick<SocialAccount, 'platform' | 'username'>) {
  return a.username ? `${PLATFORM_CONFIG[a.platform].label} · ${handle(a.username)}` : PLATFORM_CONFIG[a.platform].label;
}
