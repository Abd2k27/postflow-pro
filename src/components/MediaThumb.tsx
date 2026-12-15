import { useState } from 'react';
import { ImageOff, Play } from 'lucide-react';
import type { MediaAsset } from '@/types/post';
import { cn } from '@/lib/utils';

/**
 * Renders a media preview that works for both images and videos,
 * with a graceful fallback when the file can't be loaded.
 */
export function MediaThumb({
  media,
  className,
  showPlay = true,
}: {
  media: Pick<MediaAsset, 'url' | 'type' | 'name' | 'thumbnailUrl'>;
  className?: string;
  showPlay?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const isVideo = media.type === 'video' || /\.(mp4|mov|webm|m4v)(\?|$)/i.test(media.url);

  if (failed) {
    return (
      <div className={cn('flex items-center justify-center bg-muted text-muted-foreground', className)}>
        <ImageOff className="h-1/4 max-h-8 w-1/4 max-w-8" />
      </div>
    );
  }

  if (isVideo && !media.thumbnailUrl) {
    return (
      <div className={cn('relative overflow-hidden bg-black', className)}>
        <video
          src={`${media.url}#t=0.1`}
          preload="metadata"
          muted
          playsInline
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
        {showPlay && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex h-1/3 max-h-10 min-h-5 w-1/3 max-w-10 min-w-5 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm">
              <Play className="h-1/2 w-1/2 fill-current" />
            </span>
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={media.thumbnailUrl || media.url}
      alt={media.name}
      loading="lazy"
      className={cn('object-cover', className)}
      onError={() => setFailed(true)}
    />
  );
}
