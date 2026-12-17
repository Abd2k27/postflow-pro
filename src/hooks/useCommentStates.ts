import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';
import type { Comment } from '@/hooks/useComments';
import type { Platform } from '@/types/post';

export interface CommentState {
  status: 'done' | null;
  assignedTo: string | null;
  note: string | null;
  noteBy: string | null;
  noteAt: string | null;
}

export type CommentStatus = 'todo' | 'replied' | 'done';
export type CommentFilter = 'all' | CommentStatus | 'mine';

export const stateKey = (platform: Platform, commentId: string) => `${platform}:${commentId}`;

/** First reply written by the channel itself, if any. */
export const ownReply = (c: Comment) =>
  c.replies.filter((r) => r.own).sort((a, b) => a.created_at.localeCompare(b.created_at))[0];

/** Replied (the channel answered in the conversation) wins over the team's own marks. */
export function commentStatus(c: Comment, state?: CommentState): CommentStatus {
  if (ownReply(c)) return 'replied';
  return state?.status === 'done' ? 'done' : 'todo';
}

export function matchesFilter(filter: CommentFilter, c: Comment, state: CommentState | undefined, me: string | undefined) {
  if (filter === 'all') return true;
  if (filter === 'mine') return !!me && state?.assignedTo === me;
  return commentStatus(c, state) === filter;
}

/** The team's marks on the workspace's comments, by "platform:commentId". */
export function useCommentStates() {
  const wsId = useWorkspaceId();
  return useQuery({
    queryKey: ['comment-states', wsId],
    enabled: !!wsId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('comment_states')
        .select('platform, comment_id, status, assigned_to, note, note_by, note_at')
        .eq('user_id', wsId!);
      if (error) throw error;
      return new Map<string, CommentState>(
        (data ?? []).map((r) => [
          stateKey(r.platform, r.comment_id),
          { status: r.status, assignedTo: r.assigned_to, note: r.note, noteBy: r.note_by, noteAt: r.note_at },
        ])
      );
    },
  });
}

export function useUpdateCommentState() {
  const wsId = useWorkspaceId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: {
      platform: Platform;
      commentId: string;
      platformPostId: string;
      patch: Partial<{ status: 'done' | null; assigned_to: string | null; note: string | null }>;
    }) => {
      const { data: { user } } = await supabase.auth.getUser();
      const row: Record<string, unknown> = {
        user_id: wsId!,
        platform: v.platform,
        comment_id: v.commentId,
        platform_post_id: v.platformPostId,
        ...v.patch,
        updated_by: user?.id,
        updated_at: new Date().toISOString(),
      };
      if ('note' in v.patch) {
        row.note = v.patch.note?.trim() || null;
        row.note_by = row.note ? user?.id : null;
        row.note_at = row.note ? new Date().toISOString() : null;
      }
      const { error } = await supabase.from('comment_states').upsert(row, { onConflict: 'user_id,platform,comment_id' });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['comment-states'] }),
  });
}

export interface ResponseStats {
  total: number;
  todo: number;
  replied: number;
  /** Share of comments that got a reply, 0–1 */
  rate: number | null;
  /** Average time to the first reply, in ms */
  avgResponseMs: number | null;
  /** Oldest comment still to handle */
  oldestTodo: string | null;
}

/** Response figures over these comments (the channel's own comments are left out). */
export function responseStats(items: { c: Comment; platform: Platform }[], states?: Map<string, CommentState>): ResponseStats {
  const theirs = items.filter((i) => !i.c.own);
  let todo = 0;
  let replied = 0;
  let delay = 0;
  let oldestTodo: string | null = null;
  for (const { c, platform } of theirs) {
    const status = commentStatus(c, states?.get(stateKey(platform, c.id)));
    if (status === 'todo') {
      todo++;
      if (!oldestTodo || c.created_at < oldestTodo) oldestTodo = c.created_at;
    } else if (status === 'replied') {
      replied++;
      delay += Math.max(0, new Date(ownReply(c)!.created_at).getTime() - new Date(c.created_at).getTime());
    }
  }
  return {
    total: theirs.length,
    todo,
    replied,
    rate: theirs.length ? replied / theirs.length : null,
    avgResponseMs: replied ? delay / replied : null,
    oldestTodo,
  };
}
