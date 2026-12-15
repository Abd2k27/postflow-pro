import type { Post } from '@/types/post';

/** The date a post belongs to on the calendar: when it is/was scheduled, else when it went out, else creation. */
export function postDate(post: Post): Date {
  const published = post.platformPosts.find((pp) => pp.publishedAt)?.publishedAt;
  return new Date(post.scheduledAt ?? published ?? post.createdAt);
}

export type PublishTab = 'queue' | 'approvals' | 'drafts' | 'sent';

/** Buffer-style buckets: Queue = waiting to go out, Approvals = submitted by a contributor, Drafts, Sent = already attempted. */
export function postTab(post: Post): PublishTab {
  if (post.status === 'draft') return 'drafts';
  if (post.status === 'pending_approval') return 'approvals';
  if (post.status === 'scheduled' || post.status === 'publishing') return 'queue';
  return 'sent';
}
