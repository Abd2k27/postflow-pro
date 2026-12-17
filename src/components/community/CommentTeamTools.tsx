import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Check, CircleDot, MessageSquareReply, RotateCcw, StickyNote, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useCurrentWorkspace } from '@/contexts/WorkspaceContext';
import { useWorkspaceMembers } from '@/hooks/useTeam';
import { commentStatus, stateKey, useCommentStates, useUpdateCommentState, type CommentStatus } from '@/hooks/useCommentStates';
import type { Comment } from '@/hooks/useComments';
import { formatDistanceToNow } from '@/lib/dates';
import { cn } from '@/lib/utils';
import type { Platform } from '@/types/post';

const STATUS_STYLE: Record<CommentStatus, { label: string; icon: typeof Check; className: string }> = {
  todo: { label: 'To handle', icon: CircleDot, className: 'bg-pastel-sun/70 text-amber-900 dark:text-amber-200' },
  replied: { label: 'Replied', icon: MessageSquareReply, className: 'bg-pastel-mint text-emerald-900 dark:text-emerald-200' },
  done: { label: 'Done', icon: Check, className: 'bg-muted text-muted-foreground' },
};

export function StatusChip({ status }: { status: CommentStatus }) {
  const { t } = useTranslation();
  const s = STATUS_STYLE[status];
  return (
    <span className={cn('flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold', s.className)}>
      <s.icon className="h-2.5 w-2.5" /> {t(s.label)}
    </span>
  );
}

const initials = (name: string) =>
  name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

/** Status, assignment and internal note of one comment: shared with the team, never published. */
export function CommentTeamTools({ comment, platform, platformPostId }: { comment: Comment; platform: Platform; platformPostId: string }) {
  const { t } = useTranslation();
  const { workspaceId } = useCurrentWorkspace();
  const { data: states } = useCommentStates();
  const { data: members } = useWorkspaceMembers(workspaceId);
  const update = useUpdateCommentState();
  const state = states?.get(stateKey(platform, comment.id));
  const status = commentStatus(comment, state);
  const [editingNote, setEditingNote] = useState(false);
  const [note, setNote] = useState(state?.note ?? '');
  const name = (id: string | null | undefined) => {
    const m = members?.find((x) => x.userId === id);
    return m ? m.name || m.email : t('A former member');
  };
  const assignee = state?.assignedTo ? name(state.assignedTo) : null;

  const save = (patch: Parameters<typeof update.mutate>[0]['patch'], done?: string) =>
    update.mutate(
      { platform, commentId: comment.id, platformPostId, patch },
      {
        onSuccess: () => done && toast.success(done),
        onError: (e) => toast.error(e instanceof Error ? e.message : t('Could not save')),
      }
    );

  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusChip status={status} />
        {status === 'todo' && (
          <Button variant="ghost" size="sm" className="h-6 gap-1 px-2 text-[11px]" onClick={() => save({ status: 'done' })} disabled={update.isPending}>
            <Check className="h-3 w-3" /> {t('Mark as done')}
          </Button>
        )}
        {status === 'done' && (
          <Button variant="ghost" size="sm" className="h-6 gap-1 px-2 text-[11px]" onClick={() => save({ status: null })} disabled={update.isPending}>
            <RotateCcw className="h-3 w-3" /> {t('Reopen')}
          </Button>
        )}
        {(members?.length ?? 0) > 1 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className={cn(
                  'flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-semibold transition-colors',
                  assignee ? 'bg-pastel-lilac text-violet-900 dark:text-violet-200' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                {assignee ? (
                  <>
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-background/70 text-[8px]">{initials(assignee)}</span>
                    {assignee}
                  </>
                ) : (
                  <>
                    <UserRound className="h-3 w-3" /> {t('Assign')}
                  </>
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuLabel className="text-xs">{t('Assign to')}</DropdownMenuLabel>
              {members!.map((m) => (
                <DropdownMenuItem key={m.userId} onClick={() => save({ assigned_to: m.userId }, t('Assigned to {{name}}', { name: m.name || m.email }))}>
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-muted text-[9px] font-semibold">{initials(m.name || m.email)}</span>
                  <span className="truncate">{m.name || m.email}</span>
                  {state?.assignedTo === m.userId && <Check className="ml-auto h-3.5 w-3.5" />}
                </DropdownMenuItem>
              ))}
              {state?.assignedTo && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => save({ assigned_to: null })}>{t('Unassign')}</DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {!state?.note && !editingNote && (
          <Button variant="ghost" size="sm" className="h-6 gap-1 px-2 text-[11px]" onClick={() => setEditingNote(true)}>
            <StickyNote className="h-3 w-3" /> {t('Note for the team')}
          </Button>
        )}
      </div>

      {editingNote ? (
        <div className="rounded-xl border border-border bg-pastel-sun/20 p-2">
          <textarea
            autoFocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1000}
            placeholder={t('Only your team sees this note. It is never published.')}
            className="min-h-[56px] w-full resize-none bg-transparent text-xs outline-none placeholder:text-muted-foreground"
          />
          <div className="flex justify-end gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-[11px]"
              onClick={() => {
                setNote(state?.note ?? '');
                setEditingNote(false);
              }}
            >
              {t('Cancel')}
            </Button>
            <Button
              size="sm"
              className="h-6 px-2 text-[11px]"
              disabled={update.isPending}
              onClick={() => {
                save({ note }, note.trim() ? t('Note saved') : t('Note deleted'));
                setEditingNote(false);
              }}
            >
              {t('Save')}
            </Button>
          </div>
        </div>
      ) : (
        state?.note && (
          <button
            onClick={() => {
              setNote(state.note ?? '');
              setEditingNote(true);
            }}
            className="block w-full rounded-xl bg-pastel-sun/30 px-3 py-2 text-left text-xs hover:bg-pastel-sun/50"
            title={t('Edit the note')}
          >
            <span className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
              <StickyNote className="h-2.5 w-2.5" /> {name(state.noteBy)}
              {state.noteAt && ` · ${formatDistanceToNow(new Date(state.noteAt), { addSuffix: true })}`}
            </span>
            <span className="mt-0.5 block whitespace-pre-wrap break-words">{state.note}</span>
          </button>
        )
      )}
    </div>
  );
}
