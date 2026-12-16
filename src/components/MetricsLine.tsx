import { useTranslation } from 'react-i18next';
import { Heart, MessageCircle, Repeat2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PostMetrics } from '@/types/post';

/** "♥ 12  💬 3  ↻ 1" */
export function MetricsLine({ metrics, className }: { metrics: PostMetrics; className?: string }) {
  const { t } = useTranslation();
  return (
    <span className={cn('inline-flex items-center gap-2.5 text-xs text-muted-foreground', className)}>
      <span className="inline-flex items-center gap-1" title={t('Likes')}>
        <Heart className="h-3 w-3" /> {metrics.likes}
      </span>
      <span className="inline-flex items-center gap-1" title={t('Comments')}>
        <MessageCircle className="h-3 w-3" /> {metrics.comments}
      </span>
      {metrics.shares !== undefined && (
        <span className="inline-flex items-center gap-1" title={t('Shares')}>
          <Repeat2 className="h-3 w-3" /> {metrics.shares}
        </span>
      )}
    </span>
  );
}
