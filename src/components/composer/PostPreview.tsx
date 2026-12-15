import { useTranslation } from 'react-i18next';
import { Heart, MessageCircle, Send, Bookmark, ThumbsUp, Share2, Music2 } from 'lucide-react';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { cn } from '@/lib/utils';
import type { Platform } from '@/types/post';

export interface PreviewMedia {
  url: string;
  type: 'image' | 'video';
}

interface PreviewProps {
  platform: Platform;
  name: string;
  caption: string;
  hashtags: string[];
  media?: PreviewMedia | null;
}

function Media({ media, className }: { media?: PreviewMedia | null; className?: string }) {
  const { t } = useTranslation();
  if (!media) {
    return <div className={cn('flex items-center justify-center bg-muted text-xs text-muted-foreground', className)}>{t('No media')}</div>;
  }
  return media.type === 'video' ? (
    <video src={media.url} className={cn('object-cover', className)} muted playsInline autoPlay loop />
  ) : (
    <img src={media.url} alt="" className={cn('object-cover', className)} />
  );
}

function Avatar({ platform, name }: { platform: Platform; name: string }) {
  const Icon = PlatformIcons[platform];
  return (
    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold', PLATFORM_TILE[platform])}>
      {name ? name[0]?.toUpperCase() : <Icon className="h-4 w-4" />}
    </span>
  );
}

function Text({ caption, hashtags }: { caption: string; hashtags: string[] }) {
  const { t } = useTranslation();
  return (
    <>
      <span className="whitespace-pre-wrap">{caption || <span className="text-muted-foreground">{t('Your caption will appear here…')}</span>}</span>
      {hashtags.length > 0 && <span className="text-[#00376B] dark:text-sky-300"> {hashtags.join(' ')}</span>}
    </>
  );
}

export function PostPreview({ platform, name, caption, hashtags, media }: PreviewProps) {
  const handle = name || 'your_account';
  const { t } = useTranslation();

  if (platform === 'tiktok') {
    return (
      <div className="relative mx-auto aspect-[9/16] w-full max-w-[240px] overflow-hidden rounded-2xl bg-black text-white shadow-lift">
        <Media media={media} className="absolute inset-0 h-full w-full" />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-16 text-xs">
          <p className="font-semibold">@{handle.replace(/^@/, "")}</p>
          <p className="mt-1 line-clamp-3">
            {caption || t('Your caption will appear here…')} {hashtags.join(' ')}
          </p>
          <p className="mt-2 flex items-center gap-1 text-[10px] opacity-80">
            <Music2 className="h-3 w-3" /> {t('original sound')}
          </p>
        </div>
        <div className="absolute bottom-16 right-2 flex flex-col items-center gap-3 text-[10px]">
          <Heart className="h-5 w-5" />
          <MessageCircle className="h-5 w-5" />
          <Share2 className="h-5 w-5" />
        </div>
      </div>
    );
  }

  if (platform === 'instagram') {
    return (
      <div className="mx-auto w-full max-w-[320px] overflow-hidden rounded-2xl border border-border/80 bg-card text-[13px] shadow-soft">
        <div className="flex items-center gap-2 p-2.5">
          <Avatar platform={platform} name={handle} />
          <span className="font-semibold">{handle}</span>
        </div>
        <Media media={media} className="aspect-[4/5] w-full" />
        <div className="flex items-center gap-3 px-3 pt-2.5">
          <Heart className="h-5 w-5" />
          <MessageCircle className="h-5 w-5" />
          <Send className="h-5 w-5" />
          <Bookmark className="ml-auto h-5 w-5" />
        </div>
        <p className="line-clamp-4 px-3 pb-3 pt-2 leading-snug">
          <span className="mr-1 font-semibold">{handle}</span>
          <Text caption={caption} hashtags={hashtags} />
        </p>
      </div>
    );
  }

  // Facebook and others
  return (
    <div className="mx-auto w-full max-w-[340px] overflow-hidden rounded-2xl border border-border/80 bg-card text-[13px] shadow-soft">
      <div className="flex items-center gap-2 p-3">
        <Avatar platform={platform} name={handle} />
        <div>
          <p className="font-semibold leading-tight">{handle}</p>
          <p className="text-[11px] text-muted-foreground">{t('Just now')} · 🌍</p>
        </div>
      </div>
      <p className="line-clamp-5 px-3 pb-2.5 leading-snug">
        <Text caption={caption} hashtags={hashtags} />
      </p>
      {media && <Media media={media} className="max-h-72 w-full" />}
      <div className="flex justify-around border-t border-border/80 py-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><ThumbsUp className="h-3.5 w-3.5" /> {t('Like')}</span>
        <span className="flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" /> {t('Comment')}</span>
        <span className="flex items-center gap-1"><Share2 className="h-3.5 w-3.5" /> {t('Share')}</span>
      </div>
    </div>
  );
}
