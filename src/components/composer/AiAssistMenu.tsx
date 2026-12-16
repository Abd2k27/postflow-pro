import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Loader2, Sparkles } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAiAssist, type AiAction } from '@/hooks/useContentTools';
import { PLATFORM_CONFIG, type Platform } from '@/types/post';

/**
 * Composer AI menu. Text changes replace the caption (with an Undo in the toast),
 * hashtags go to the hashtag field, "adapt" fills the custom text of one channel.
 */
export function AiAssistMenu({
  caption,
  platforms,
  onCaption,
  onHashtags,
  onAdapt,
}: {
  caption: string;
  platforms: Platform[];
  onCaption: (text: string) => void;
  onHashtags: (tags: string[]) => void;
  onAdapt: (platform: Platform, text: string) => void;
}) {
  const { t } = useTranslation();
  const ai = useAiAssist();
  const [open, setOpen] = useState(false);
  const [idea, setIdea] = useState('');

  const run = async (action: AiAction, platform?: Platform) => {
    const text = action === 'write' ? idea : caption;
    if (!text.trim()) return toast.error(action === 'write' ? t('Describe your idea first') : t('Write something first.'));
    try {
      const res = await ai.mutateAsync({ action, text, platform });
      setOpen(false);
      if (action === 'hashtags') {
        onHashtags(res.text.split(/\s+/).filter((h) => h.startsWith('#')));
        toast.success(t('Hashtags added'));
      } else if (action === 'adapt' && platform) {
        onAdapt(platform, res.text);
        toast.success(t('Custom text written for {{platform}}', { platform: PLATFORM_CONFIG[platform].label }));
      } else {
        const before = caption;
        onCaption(res.text);
        setIdea('');
        toast.success(t('Text updated'), { action: { label: t('Undo'), onClick: () => onCaption(before) } });
      }
      if (res.remaining <= 5) toast.info(t('{{count}} AI requests left today', { count: res.remaining }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('The AI Assistant is not available right now.'));
    }
  };

  const items: { action: AiAction; label: string }[] = [
    { action: 'improve', label: 'Improve the text' },
    { action: 'shorter', label: 'Make it shorter' },
    { action: 'casual', label: 'More casual' },
    { action: 'professional', label: 'More professional' },
    { action: 'emojis', label: 'Add emojis' },
    { action: 'hashtags', label: 'Suggest hashtags' },
  ];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className="flex shrink-0 items-center gap-1 rounded-full bg-pastel-lilac px-2.5 py-1 text-xs font-semibold text-violet-900 dark:text-violet-200 transition hover:brightness-95">
        {ai.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} {t('AI Assistant')}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 rounded-2xl p-2">
        <form
          className="flex gap-1.5 p-1"
          onSubmit={(e) => {
            e.preventDefault();
            run('write');
          }}
        >
          <Input value={idea} onChange={(e) => setIdea(e.target.value)} placeholder={t('Write a post about…')} className="h-8 text-xs" disabled={ai.isPending} />
          <Button type="submit" size="sm" className="h-8" disabled={ai.isPending}>
            {t('Write')}
          </Button>
        </form>
        <div className="my-1 border-t border-border/70" />
        {items.map((it) => (
          <button
            key={it.action}
            type="button"
            disabled={ai.isPending}
            onClick={() => run(it.action)}
            className="block w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted disabled:opacity-50"
          >
            {t(it.label)}
          </button>
        ))}
        {platforms.length > 0 && (
          <>
            <div className="my-1 border-t border-border/70" />
            {platforms.map((p) => (
              <button
                key={p}
                type="button"
                disabled={ai.isPending}
                onClick={() => run('adapt', p)}
                className="block w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted disabled:opacity-50"
              >
                {t('Adapt for {{platform}}', { platform: PLATFORM_CONFIG[p].label })}
              </button>
            ))}
          </>
        )}
        <p className="px-2 pb-1 pt-2 text-[10px] text-muted-foreground">{t('Always reread before posting: the assistant can make mistakes.')}</p>
      </PopoverContent>
    </Popover>
  );
}
