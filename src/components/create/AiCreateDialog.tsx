import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Check, Copy, Lightbulb, LayoutTemplate, Loader2, MessageCircle, Plus, Send, Sparkles } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAiCreate, type AiMessage } from '@/hooks/useContentTools';
import { useSaveIdea, useSaveTemplate } from '@/hooks/useCreate';
import { useComposer } from '@/components/composer/ComposerContext';

type Mode = 'ideas' | 'template' | 'ask';
interface Draft {
  title: string;
  body: string;
}

const MODES: { id: Mode; label: string; icon: typeof Lightbulb; placeholder: string }[] = [
  { id: 'ideas', label: 'Post ideas', icon: Lightbulb, placeholder: 'Your business or topic, e.g. a bakery in Lyon that launches a Christmas log' },
  { id: 'template', label: 'Template', icon: LayoutTemplate, placeholder: 'What the template is for, e.g. announcing a new product, a weekly promo' },
  { id: 'ask', label: 'Ask a question', icon: MessageCircle, placeholder: 'e.g. When should I post on Instagram? How do I get more comments?' },
];

function useClipboard() {
  const { t } = useTranslation();
  return async (text: string) => {
    await navigator.clipboard.writeText(text);
    toast.success(t('Copied'));
  };
}

export function AiCreateDialog({
  open,
  onOpenChange,
  initialMode = 'ideas',
  initialInput,
  context,
  contextLabel,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initialMode?: Mode;
  /** Sent right away when the dialog opens (e.g. a question typed on the dashboard). */
  initialInput?: string;
  /** Page data sent with questions (Insights, Community), so answers are about the user's own numbers */
  context?: string;
  /** What that data is, shown above the chat */
  contextLabel?: string;
}) {
  const { t } = useTranslation();
  const ai = useAiCreate();
  const saveIdea = useSaveIdea();
  const saveTemplate = useSaveTemplate();
  const { openComposer } = useComposer();
  const copy = useClipboard();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [input, setInput] = useState('');
  const [ideas, setIdeas] = useState<Draft[]>([]);
  const [savedIdeas, setSavedIdeas] = useState<Set<number>>(new Set());
  const [template, setTemplate] = useState<Draft | null>(null);
  const [templateSaved, setTemplateSaved] = useState(false);
  const [chat, setChat] = useState<AiMessage[]>([]);
  const chatEnd = useRef<HTMLDivElement>(null);

  const current = MODES.find((m) => m.id === mode)!;

  const submit = async (preset?: string) => {
    const text = (preset ?? input).trim();
    if (!text) return;
    if (preset && mode !== 'ask') setInput(preset);
    try {
      if (mode === 'ask') {
        const history = chat;
        setChat([...history, { role: 'user', text }]);
        setInput('');
        const res = await ai.mutateAsync({ action: 'ask', text, history, context });
        setChat([...history, { role: 'user', text }, { role: 'model', text: res.text ?? '' }]);
        setTimeout(() => chatEnd.current?.scrollIntoView({ behavior: 'smooth' }), 50);
      } else if (mode === 'ideas') {
        const res = await ai.mutateAsync({ action: 'ideas', text });
        setIdeas(Array.isArray(res.data) ? (res.data as Draft[]).filter((i) => i?.title) : []);
        setSavedIdeas(new Set());
      } else {
        const res = await ai.mutateAsync({ action: 'template', text });
        const d = res.data as Draft | undefined;
        setTemplate(d?.title ? d : null);
        setTemplateSaved(false);
      }
    } catch (e) {
      if (mode === 'ask') setChat((c) => c.slice(0, -1));
      toast.error(e instanceof Error ? e.message : t('The AI Assistant is not available right now.'));
    }
  };

  // A question typed elsewhere is answered as soon as the dialog opens.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || !initialInput?.trim()) return;
    asked.current = true;
    submit(initialInput);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const addIdea = async (i: number) => {
    try {
      await saveIdea.mutateAsync({ title: ideas[i].title, body: ideas[i].body, status: 'unassigned' });
      setSavedIdeas((s) => new Set(s).add(i));
    } catch {
      toast.error(t('Could not save the idea'));
    }
  };
  const addAllIdeas = async () => {
    for (let i = 0; i < ideas.length; i++) if (!savedIdeas.has(i)) await addIdea(i);
    toast.success(t('Ideas added to your board'));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] max-w-2xl flex-col gap-4 rounded-3xl">
        <DialogTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-violet-600 dark:text-violet-400" /> {t('AI Assistant')}
        </DialogTitle>

        <div className="flex flex-wrap gap-1.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className={cn(
                'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition',
                mode === m.id ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground'
              )}
            >
              <m.icon className="h-3.5 w-3.5" /> {t(m.label)}
            </button>
          ))}
        </div>

        {/* Results */}
        <div className="min-h-[120px] flex-1 overflow-y-auto">
          {mode === 'ideas' &&
            (ideas.length ? (
              <div className="space-y-2">
                {ideas.map((idea, i) => (
                  <div key={i} className="flex items-start gap-3 rounded-2xl border border-border/80 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{idea.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{idea.body}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          onOpenChange(false);
                          openComposer({ initialCaption: `${idea.title}\n\n${idea.body}` });
                        }}
                      >
                        {t('Write it')}
                      </Button>
                      <Button variant={savedIdeas.has(i) ? 'ghost' : 'outline'} size="sm" disabled={savedIdeas.has(i)} onClick={() => addIdea(i)}>
                        {savedIdeas.has(i) ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        {savedIdeas.has(i) ? t('Added') : t('Add')}
                      </Button>
                    </div>
                  </div>
                ))}
                {savedIdeas.size < ideas.length && (
                  <Button variant="outline" size="sm" onClick={addAllIdeas} disabled={saveIdea.isPending}>
                    <Plus className="h-4 w-4" /> {t('Add all to my ideas')}
                  </Button>
                )}
              </div>
            ) : (
              <Empty text={t('Describe your business or a topic, and get ideas you can add to your Ideas board.')} />
            ))}

          {mode === 'template' &&
            (template ? (
              <div className="rounded-2xl border border-border/80 p-4">
                <p className="text-sm font-semibold">{template.title}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm">{template.body}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={templateSaved || saveTemplate.isPending}
                    onClick={async () => {
                      try {
                        await saveTemplate.mutateAsync({ title: template.title, body: template.body });
                        setTemplateSaved(true);
                        toast.success(t('Template saved'));
                      } catch {
                        toast.error(t('Could not save the template'));
                      }
                    }}
                  >
                    {templateSaved ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />} {templateSaved ? t('Saved') : t('Save as template')}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => copy(template.body)}>
                    <Copy className="h-4 w-4" /> {t('Copy')}
                  </Button>
                </div>
              </div>
            ) : (
              <Empty text={t('Say what the template is for. Parts to fill in are shown [in brackets].')} />
            ))}

          {mode === 'ask' && context && contextLabel && (
            <p className="mb-3 flex items-center gap-1.5 rounded-full bg-muted/70 px-3 py-1.5 text-[11px] font-medium text-muted-foreground">
              <Sparkles className="h-3 w-3" /> {contextLabel}
            </p>
          )}
          {mode === 'ask' &&
            (chat.length ? (
              <div className="space-y-3">
                {chat.map((m, i) => (
                  <div key={i} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                    <div
                      className={cn(
                        'max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm',
                        m.role === 'user' ? 'bg-foreground text-background' : 'bg-muted'
                      )}
                    >
                      {m.text}
                      {m.role === 'model' && (
                        <div className="mt-2 flex gap-1">
                          <button onClick={() => copy(m.text)} className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-muted-foreground hover:bg-background">
                            {t('Copy')}
                          </button>
                          <button
                            onClick={async () => {
                              await saveIdea.mutateAsync({ title: chat[i - 1]?.text.slice(0, 80) ?? t('AI answer'), body: m.text, status: 'unassigned' });
                              toast.success(t('Saved to your ideas'));
                            }}
                            className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-muted-foreground hover:bg-background"
                          >
                            {t('Save as idea')}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {ai.isPending && (
                  <div className="flex">
                    <div className="rounded-2xl bg-muted px-4 py-2.5">
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    </div>
                  </div>
                )}
                <div ref={chatEnd} />
              </div>
            ) : (
              <Empty text={t('Ask anything about your social media: what to post, when, how to grow, how to answer a comment…')} />
            ))}
        </div>

        {/* Input */}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={t(current.placeholder)}
            rows={2}
            maxLength={2000}
            className="min-h-[52px] flex-1 resize-none rounded-2xl border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
            autoFocus
          />
          <Button type="submit" disabled={ai.isPending || !input.trim()} className="h-[52px]">
            {ai.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === 'ask' ? <Send className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
            {mode === 'ask' ? t('Send') : t('Generate')}
          </Button>
        </form>
        <p className="-mt-2 text-[10px] text-muted-foreground">{t('Always reread before posting: the assistant can make mistakes.')}</p>
      </DialogContent>
    </Dialog>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border p-6 text-center">
      <Sparkles className="h-6 w-6 text-violet-500" />
      <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
    </div>
  );
}
