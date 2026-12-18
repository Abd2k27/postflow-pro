import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LayoutGrid, Lightbulb, Plus, Rss, Sparkles, SquareKanban } from 'lucide-react';
import { AiCreateDialog } from '@/components/create/AiCreateDialog';
import { DashboardLayout } from '@/components/DashboardLayout';
import { Button } from '@/components/ui/button';
import { IdeasBoard } from '@/components/create/IdeasBoard';
import { IdeaDialog } from '@/components/create/IdeaDialog';
import { TemplatesTab } from '@/components/create/TemplatesTab';
import { FeedsTab } from '@/components/create/FeedsTab';
import { cn } from '@/lib/utils';
import { TagPicker } from '@/components/TagPicker';

type Tab = 'ideas' | 'templates' | 'feeds';

const TABS: { id: Tab; label: string }[] = [
  { id: 'ideas', label: 'Ideas' },
  { id: 'templates', label: 'Templates' },
  { id: 'feeds', label: 'Feeds' },
];

export default function Create() {
  const [params, setParams] = useSearchParams();
  const { t } = useTranslation();
  const tab = (TABS.some((tb) => tb.id === params.get('tab')) ? params.get('tab') : 'ideas') as Tab;
  const view = params.get('view') === 'gallery' ? 'gallery' : 'board';
  const [tagFilter, setTagFilter] = useState<string[]>([]);
  const [newIdeaKey, setNewIdeaKey] = useState<number | null>(null);
  const [newTemplateOpen, setNewTemplateOpen] = useState(false);
  const [addFeedOpen, setAddFeedOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next, { replace: true });
  };

  const primary =
    tab === 'ideas'
      ? { label: t('New idea'), onClick: () => setNewIdeaKey(Date.now()) }
      : tab === 'templates'
        ? { label: t('New template'), onClick: () => setNewTemplateOpen(true) }
        : { label: t('New feed'), onClick: () => setAddFeedOpen(true) };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="flex items-center gap-2.5 text-xl font-semibold sm:text-2xl lg:text-3xl">
            {tab === 'feeds' ? <Rss className="h-5 w-5 sm:h-6 sm:w-6" /> : <Lightbulb className="h-5 w-5 sm:h-6 sm:w-6" />} {t('Create')}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            {tab === 'ideas' && <TagPicker value={tagFilter} onChange={setTagFilter} label={t('Filter by tag')} iconOnlyOnMobile className="max-sm:h-9" />}
            {tab === 'ideas' && (
              <div className="flex rounded-full border border-border bg-card p-0.5">
                {[
                  { id: 'board', icon: SquareKanban, label: 'Board' },
                  { id: 'gallery', icon: LayoutGrid, label: 'Gallery' },
                ].map((v) => (
                  <button
                    key={v.id}
                    onClick={() => setParam('view', v.id)}
                    aria-label={t(v.label)}
                    title={t(v.label)}
                    className={cn(
                      'flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-colors sm:py-1.5',
                      view === v.id ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <v.icon className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{t(v.label)}</span>
                  </button>
                ))}
              </div>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => setAiOpen(true)}
              className="border-violet-200 dark:border-violet-500/30 bg-pastel-lilac text-violet-900 dark:text-violet-200 hover:bg-pastel-lilac/80 max-sm:h-9 max-sm:w-9 max-sm:p-0"
              aria-label={t('AI Assistant')}
              title={t('AI Assistant')}
            >
              <Sparkles className="h-4 w-4" /> <span className="hidden sm:inline">{t('AI Assistant')}</span>
            </Button>
            <Button size="sm" onClick={primary.onClick}>
              <Plus className="h-4 w-4" /> {primary.label}
            </Button>
          </div>
        </div>

        <div className="flex gap-5 border-b border-border/80">
          {TABS.map((tb) => (
            <button
              key={tb.id}
              onClick={() => setParam('tab', tb.id)}
              className={cn(
                '-mb-px border-b-2 pb-2.5 text-sm font-semibold transition-colors',
                tab === tb.id ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
            >
              {t(tb.label)}
            </button>
          ))}
        </div>

        {tab === 'ideas' && <IdeasBoard view={view} tagFilter={tagFilter} />}
        {tab === 'templates' && <TemplatesTab newTemplateOpen={newTemplateOpen} setNewTemplateOpen={setNewTemplateOpen} />}
        {tab === 'feeds' && <FeedsTab addOpen={addFeedOpen} setAddOpen={setAddFeedOpen} />}

        {aiOpen && (
          <AiCreateDialog open onOpenChange={setAiOpen} initialMode={tab === 'templates' ? 'template' : 'ideas'} />
        )}
        {newIdeaKey && <IdeaDialog key={newIdeaKey} open onOpenChange={(o) => !o && setNewIdeaKey(null)} />}
      </div>
    </DashboardLayout>
  );
}
