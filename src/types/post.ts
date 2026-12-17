export type Platform = 'twitter' | 'instagram' | 'facebook' | 'tiktok' | 'youtube' | 'linkedin';

export type ConnectionMode = 'assisted' | 'auto' | 'reminder';

export type PublishStatus = 'pending' | 'publishing' | 'published' | 'failed' | 'awaiting_confirmation';

export interface SocialAccount {
  id: string;
  platform: Platform;
  username: string;
  avatarUrl: string;
  connected: boolean;
  connectedAt?: string;
  connectionMode: ConnectionMode;
}

/** One destination of a post: an account and its own settings. */
export interface PostChannel {
  accountId: string;
  platform: Platform;
  metadata: Record<string, unknown>;
}

export interface MediaAsset {
  id: string;
  url: string;
  type: 'image' | 'video';
  name: string;
  size: number;
  thumbnailUrl?: string;
  storagePath?: string;
}

/** Engagement of a published channel post (refreshed every 6 hours). */
export interface PostMetrics {
  likes: number;
  comments: number;
  shares?: number;
  /** Unique accounts that saw the post (Facebook, Instagram) */
  reach?: number;
  /** Times the post was displayed or played */
  views?: number;
  url?: string;
}

export interface PlatformPost {
  /** Row id of this channel post. */
  id?: string;
  platform: Platform;
  /** The account it goes to (several accounts per network are allowed). */
  accountId?: string | null;
  status: PublishStatus;
  platformPostId?: string;
  errorMessage?: string;
  publishedAt?: string;
  metrics?: PostMetrics | null;
  metricsUpdatedAt?: string | null;
  metadata?: Record<string, unknown>;
}

export interface Post {
  id: string;
  caption: string;
  hashtags: string[];
  media?: MediaAsset;
  mediaId?: string;
  /** Carousel: media after the first one, in order. */
  extraMediaIds: string[];
  tagIds: string[];
  /** Team member who wrote the post (null for older posts). */
  createdBy: string | null;
  /** Made by an autolist */
  autolistId?: string | null;
  platformPosts: PlatformPost[];
  scheduledAt?: string;
  createdAt: string;
  status: 'draft' | 'pending_approval' | 'scheduled' | 'publishing' | 'published' | 'partial' | 'failed';
}

export interface DashboardStats {
  totalPosts: number;
  successfulPosts: number;
  failedPosts: number;
  scheduledPosts: number;
}

export const PLATFORM_CONFIG: Record<Platform, { label: string; color: string }> = {
  twitter: { label: 'X (Twitter)', color: 'platform-twitter' },
  instagram: { label: 'Instagram', color: 'platform-instagram' },
  facebook: { label: 'Facebook', color: 'platform-facebook' },
  tiktok: { label: 'TikTok', color: 'platform-tiktok' },
  youtube: { label: 'YouTube', color: 'platform-youtube' },
  linkedin: { label: 'LinkedIn', color: 'platform-linkedin' },
};

