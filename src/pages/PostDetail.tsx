import { useTranslation } from 'react-i18next';
import { DashboardLayout } from '@/components/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/StatusBadge';
import { PlatformIcons } from '@/components/PlatformIcon';
import { PLATFORM_CONFIG } from '@/types/post';
import { usePost } from '@/hooks/usePost';
import { useParams, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ArrowLeft, RotateCcw, ExternalLink, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { MetricsLine } from '@/components/MetricsLine';
import { useChannelLabel } from '@/hooks/useAccounts';

export default function PostDetail() {
  const { t } = useTranslation();
  const labelFor = useChannelLabel();
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: post, isLoading, error } = usePost(id);
  const queryClient = useQueryClient();

  // TikTok processes videos asynchronously: poll its publish status while it is processing
  const tiktokProcessing = post?.platformPosts.some(
    (pp) => pp.platform === 'tiktok' && pp.status === 'publishing'
  );
  useEffect(() => {
    if (!tiktokProcessing || !id) return;
    const check = async () => {
      await supabase.functions.invoke('tiktok-post-status', { body: { post_id: id } });
      queryClient.invalidateQueries({ queryKey: ['post', id] });
    };
    const timer = setInterval(check, 15000);
    check();
    return () => clearInterval(timer);
  }, [tiktokProcessing, id, queryClient]);

  if (isLoading) {
    return (
      <DashboardLayout>
        <div className="mx-auto max-w-3xl space-y-6">
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-60 w-full" />
        </div>
      </DashboardLayout>
    );
  }

  if (error || !post) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center py-20">
          <p className="text-muted-foreground">{t('Post not found')}</p>
          <Button variant="ghost" onClick={() => navigate('/history')} className="mt-4">
            {t('Back to History')}
          </Button>
        </div>
      </DashboardLayout>
    );
  }

  const handleRetry = async (pp: (typeof post.platformPosts)[number]) => {
    toast.info(t('Retrying {{platform}}…', { platform: labelFor(pp) }));
    await supabase.functions.invoke('retry-platform', {
      body: { post_id: post.id, platform: pp.platform, platform_post_id: pp.id },
    });
  };

  const getPlatformUrl = (platform: string, platformPostId: string): string | null => {
    switch (platform) {
      case 'twitter':
        return `https://twitter.com/i/status/${platformPostId}`;
      case 'facebook':
        return `https://www.facebook.com/${platformPostId}`;
      case 'instagram':
        return `https://www.instagram.com/p/${platformPostId}`;
      case 'youtube':
        return `https://www.youtube.com/watch?v=${platformPostId}`;
      case 'tiktok':
        // Only public posts get a numeric post id (private posts keep the publish_id)
        return /^\d+$/.test(platformPostId) ? `https://www.tiktok.com/@/video/${platformPostId}` : null;
      case 'linkedin':
        return `https://www.linkedin.com/feed/update/${platformPostId}`;
      default:
        return null;
    }
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl space-y-4 sm:space-y-6">
        <Button variant="ghost" onClick={() => navigate(-1)} className="-ml-3 gap-1.5">
          <ArrowLeft className="h-4 w-4" /> {t('Back')}
        </Button>

        <div>
          <h1 className="text-xl font-semibold sm:text-2xl lg:text-3xl">{t('Post Detail')}</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Created {new Date(post.createdAt).toLocaleString()}
          </p>
        </div>

        {/* Media */}
        {post.media && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t('Media')}</CardTitle>
            </CardHeader>
            <CardContent>
              {post.media.type === 'video' ? (
                <video
                  src={post.media.url}
                  controls
                  playsInline
                  className="max-h-[60vh] w-full sm:max-h-[480px] rounded-lg bg-black object-contain"
                />
              ) : (
                <img
                  src={post.media.url}
                  alt={post.media.name}
                  className="max-h-[60vh] w-full sm:max-h-[480px] rounded-lg object-contain"
                />
              )}
            </CardContent>
          </Card>
        )}

        {/* Caption */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t('Caption')}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-relaxed">{post.caption}</p>
            {post.hashtags.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {post.hashtags.map((h) => (
                  <span key={h} className="rounded bg-accent px-2 py-0.5 text-xs text-accent-foreground">
                    {h}
                  </span>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Platform Status */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t('Platform Status')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {tiktokProcessing && (
              <Alert className="py-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <AlertDescription className="text-xs">
                  {t('TikTok is processing your video. It may take a few minutes for the content to process and be visible on your profile.')}
                </AlertDescription>
              </Alert>
            )}
            {post.platformPosts.map((pp) => {
              const Icon = PlatformIcons[pp.platform];

              return (
                <div
                  key={pp.id ?? pp.platform}
                  className="flex items-center justify-between rounded-lg border p-3"
                >
                  <div className="flex items-center gap-3">
                    <Icon className="h-5 w-5" />
                    <div>
                      <p className="text-sm font-medium">{labelFor(pp)}</p>
                      {pp.platformPostId && (
                        pp.platform === 'tiktok' && !/^\d+$/.test(pp.platformPostId) ? (
                          // Private or not-yet-public TikTok posts have no public post id
                          <p className="text-xs text-muted-foreground">
                            {pp.status === 'published'
                              ? t('Posted to your TikTok profile. A public link is available once the post is public.')
                              : t('Sent to TikTok')}
                          </p>
                        ) : (
                          <p className="font-mono text-xs text-muted-foreground">
                            ID: {pp.platformPostId}
                          </p>
                        )
                      )}
                      {pp.errorMessage && (
                        <p className="text-xs text-destructive">{pp.errorMessage}</p>
                      )}
                      {pp.metrics && <MetricsLine metrics={pp.metrics} className="mt-1" />}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={pp.status} />

                    {pp.status === 'failed' && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => handleRetry(pp)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {pp.status === 'published' && pp.platformPostId && getPlatformUrl(pp.platform, pp.platformPostId) && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => {
                          const url = getPlatformUrl(pp.platform, pp.platformPostId!);
                          if (url) window.open(url, '_blank', 'noopener');
                        }}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
