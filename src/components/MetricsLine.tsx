import { useTranslation } from 'react-i18next';
import { Eye, Heart, MessageCircle, Repeat2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PostMetrics } from '@/types/post';

/** 1234 → "1.2k" */
const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k` : String(n));

/** "👁 1.2k  ♥ 12  💬 3  ↻ 1" */
export function MetricsLine({ metrics, className }: { metrics: PostMetrics; className?: string }) {
  const { t } = useTranslation();
  return (
    <span className={cn('inline-flex items-center gap-2.5 text-xs text-muted-foreground', className)}>
      {metrics.views !== undefined && (
        <span className="inline-flex items-center gap-1" title={t('Views')}>
          <Eye className="h-3 w-3" /> {compact(metrics.views)}
        </span>
      )}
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
