import { PLATFORM_CONFIG, type SocialAccount } from '@/types/post';

/** "@name" */
export const handle = (username?: string) => (username ? (username.startsWith('@') ? username : `@${username}`) : '');

/** "TikTok · @name" */
export function channelLabel(a: Pick<SocialAccount, 'platform' | 'username'>) {
  return a.username ? `${PLATFORM_CONFIG[a.platform].label} · ${handle(a.username)}` : PLATFORM_CONFIG[a.platform].label;
}
