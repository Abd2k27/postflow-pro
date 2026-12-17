import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUp, Clock, FileText, Lightbulb, Sparkles } from 'lucide-react';
import { AiCreateDialog } from '@/components/create/AiCreateDialog';
import { cn } from '@/lib/utils';

type Open = { mode: 'ideas' | 'template' | 'ask'; input?: string; key: number } | null;

export interface AiQuestion {
  label: string;
  question: string;
}

/**
 * Shortcut to the AI Assistant: ask a question, or start ideas / a template (dashboard).
 * With context (Insights, Community), questions are answered from that page's data, and
 * `questions` replaces the shortcuts.
 */
export function AiAskBar({
  className,
  context,
  contextLabel,
  questions,
  placeholder,
}: {
  className?: string;
  context?: string;
  contextLabel?: string;
  questions?: AiQuestion[];
  placeholder?: string;
}) {
  const { t } = useTranslation();
  const [question, setQuestion] = useState('');
  const [open, setOpen] = useState<Open>(null);

  const start = (mode: 'ideas' | 'template' | 'ask', input?: string) => setOpen({ mode, input, key: Date.now() });

  const shortcuts = questions
    ? questions.map((q) => ({ label: q.label, icon: Sparkles, onClick: () => start('ask', q.question) }))
    : [
    { label: 'Post ideas', icon: Lightbulb, onClick: () => start('ideas') },
    { label: 'Template', icon: FileText, onClick: () => start('template') },
    {
      label: 'Best time to post?',
      icon: Clock,
      onClick: () => start('ask', t('When is the best time to post on Facebook, Instagram and TikTok for a small business?')),
    },
  ];

  return (
    <div className={cn('w-full max-w-2xl space-y-2', className)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!question.trim()) return start('ask');
          start('ask', question);
          setQuestion('');
        }}
        className="flex items-center gap-2 rounded-full border border-border/80 bg-card p-1.5 pl-2 shadow-soft transition-colors focus-within:border-primary/50"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pastel-lilac">
          <Sparkles className="h-4 w-4" />
        </span>
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={placeholder ?? t('Ask the AI Assistant anything…')}
          aria-label={t('Ask the AI Assistant')}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        <button
          type="submit"
          aria-label={t('Ask')}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-opacity hover:opacity-90"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      </form>
      <div className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:pl-1 sm:pr-0">
        {shortcuts.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={s.onClick}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-muted/70 px-2.5 py-1.5 text-xs sm:py-1 sm:text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <s.icon className="h-3 w-3" /> {t(s.label)}
          </button>
        ))}
      </div>

      {open && (
        <AiCreateDialog
          key={open.key}
          open
          onOpenChange={(o) => !o && setOpen(null)}
          initialMode={open.mode}
          initialInput={open.input}
          context={context}
          contextLabel={contextLabel}
        />
      )}
    </div>
  );
}
