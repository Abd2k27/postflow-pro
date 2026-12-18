import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { addDays, format as fmt, startOfWeek } from 'date-fns';
import { CalendarDays, Eye, Heart, Pencil, Send, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { usePreferences, useSavePreferences, type GoalId, type Goals } from '@/hooks/useWorkspace';
import { interactions, postMetrics } from '@/hooks/useInsights';
import { postDate, postTab } from '@/lib/postDate';
import { cn } from '@/lib/utils';
import type { Post } from '@/types/post';

export const DEFAULT_GOALS: Goals = { posts: 3 };

/** Goals the user can track each week, in display order. */
export const GOALS: { id: GoalId; label: string; unit: string; icon: typeof Send; suggested: number; max: number }[] = [
  { id: 'posts', label: 'Posts', unit: 'posts this week', icon: Send, suggested: 3, max: 100 },
  { id: 'days', label: 'Active days', unit: 'days with a post', icon: CalendarDays, suggested: 3, max: 7 },
  { id: 'interactions', label: 'Interactions', unit: 'likes, comments and shares', icon: Heart, suggested: 50, max: 1_000_000 },
  { id: 'views', label: 'Views', unit: 'views of this week’s posts', icon: Eye, suggested: 500, max: 10_000_000 },
];

/** The user's goals (a target of 0 = not tracked). */
export function useGoals(): Goals {
  const { prefs } = usePreferences();
  return prefs.goals ?? DEFAULT_GOALS;
}

/** This week's value for each goal. Posts count everything planned this week; the rest, what was published. */
export function weeklyProgress(posts: Post[], weekStartsOn: 0 | 1, now = new Date()): Record<GoalId, number> {
  const start = startOfWeek(now, { weekStartsOn });
  const end = addDays(start, 7);
  const inWeek = (p: Post) => postDate(p) >= start && postDate(p) < end;
  const sent = posts.filter((p) => postTab(p) === 'sent' && inWeek(p) && p.platformPosts.some((pp) => pp.status === 'published'));
  return {
    posts: posts.filter((p) => postTab(p) !== 'drafts' && inWeek(p)).length,
    days: new Set(sent.map((p) => fmt(postDate(p), 'yyyy-MM-dd'))).size,
    interactions: sent.reduce((a, p) => a + interactions(postMetrics(p)), 0),
    views: sent.reduce((a, p) => a + (postMetrics(p)?.views ?? 0), 0),
  };
}

function GoalsDialog({ open, onOpenChange, goals }: { open: boolean; onOpenChange: (o: boolean) => void; goals: Goals }) {
  const { t } = useTranslation();
  const save = useSavePreferences();
  const [draft, setDraft] = useState<Goals>(goals);

  const onSave = async () => {
    try {
      await save.mutateAsync({ goals: draft });
      toast.success(t('Goals saved'));
      onOpenChange(false);
    } catch {
      toast.error(t('Could not save your goals'));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('Weekly goals')}</DialogTitle>
          <DialogDescription>{t('Choose what you want to track each week, and your target.')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {GOALS.map((g) => {
            const on = (draft[g.id] ?? 0) > 0;
            return (
              <div key={g.id} className="flex items-center gap-3 rounded-2xl border border-border/80 p-3">
                <g.icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{t(g.label)}</p>
                  <p className="text-xs text-muted-foreground">{t(g.unit)}</p>
                </div>
                {on && (
                  <Input
                    type="number"
                    min={1}
                    max={g.max}
                    value={draft[g.id]}
                    onChange={(e) => {
                      const v = Math.min(g.max, Math.max(1, Math.round(Number(e.target.value) || 1)));
                      setDraft((d) => ({ ...d, [g.id]: v }));
                    }}
                    aria-label={t('Target for {{goal}}', { goal: t(g.label) })}
                    className="h-8 w-24 text-right"
                  />
                )}
                <Switch
                  checked={on}
                  onCheckedChange={(c) => setDraft((d) => ({ ...d, [g.id]: c ? goals[g.id] || g.suggested : 0 }))}
                  aria-label={t('Track {{goal}}', { goal: t(g.label) })}
                />
              </div>
            );
          })}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('Cancel')}
          </Button>
          <Button onClick={onSave} disabled={save.isPending}>
            {t('Save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Dashboard panel: progress of each tracked goal this week, and a button to change them. */
export function WeeklyGoalsPanel({ posts, className }: { posts: Post[]; className?: string }) {
  const { t } = useTranslation();
  const { prefs } = usePreferences();
  const goals = useGoals();
  const [editing, setEditing] = useState(false);
  const progress = useMemo(() => weeklyProgress(posts, prefs.weekStartsOn), [posts, prefs.weekStartsOn]);
  const tracked = GOALS.filter((g) => (goals[g.id] ?? 0) > 0);

  return (
    <section className={cn('rounded-2xl border border-border/80 bg-card p-4 shadow-soft sm:p-5', className)}>
      <header className="mb-3 flex items-center justify-between gap-2 sm:mb-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Target className="h-4 w-4 text-muted-foreground" /> {t('Weekly goals')}
        </h2>
        <Button variant="ghost" size="sm" className="h-9 w-9 shrink-0 gap-1.5 p-0 text-xs sm:h-7 sm:w-auto sm:px-3" onClick={() => setEditing(true)} aria-label={t('Edit goals')} title={t('Edit goals')}>
          <Pencil className="h-3.5 w-3.5 sm:h-3 sm:w-3" /> <span className="hidden sm:inline">{t('Edit goals')}</span>
        </Button>
      </header>
      {tracked.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('No goal yet. Set one to follow your progress each week.')}</p>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:gap-4 lg:grid-cols-4">
          {tracked.map((g) => {
            const target = goals[g.id]!;
            const value = progress[g.id];
            const pct = Math.min(100, Math.round((value / target) * 100));
            return (
              <div key={g.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium">
                    <g.icon className="h-3.5 w-3.5 text-muted-foreground" /> {t(g.label)}
                  </span>
                  <span className={cn('font-semibold', pct >= 100 && 'text-emerald-600 dark:text-emerald-400')}>
                    {value.toLocaleString()} / {target.toLocaleString()}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className={cn('h-full rounded-full', pct >= 100 ? 'bg-emerald-500' : 'bg-primary')} style={{ width: `${pct}%` }} />
                </div>
                <p className="text-[11px] text-muted-foreground">{t(g.unit)}</p>
              </div>
            );
          })}
        </div>
      )}
      {editing && <GoalsDialog open onOpenChange={setEditing} goals={goals} />}
    </section>
  );
}
