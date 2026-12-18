import { useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { CheckCircle2, Copy, Download, ExternalLink, Loader2, Music2, PartyPopper, Send, Smartphone } from 'lucide-react';
import { DashboardLayout } from '@/components/DashboardLayout';
import { PushSetup } from '@/components/PushSetup';
import { Button } from '@/components/ui/button';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { useAwaitingPosts, useConfirmPublished } from '@/hooks/useReminders';
import { useChannelLabel } from '@/hooks/useAccounts';
import { useMediaAssets } from '@/hooks/useMediaAssets';
import { usePost } from '@/hooks/usePost';
import { usePreferences } from '@/hooks/useWorkspace';
import { format } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { supabase } from '@/lib/supabase';
import type { Platform, PlatformPost, Post } from '@/types/post';

// Where "Open the app" goes: universal links open the installed app on a phone.
const APP_LINKS: Record<Platform, string> = {
  instagram: 'https://www.instagram.com/',
  facebook: 'https://www.facebook.com/',
  tiktok: 'https://www.tiktok.com/upload',
  twitter: 'https://x.com/compose/post',
  youtube: 'https://studio.youtube.com/',
  linkedin: 'https://www.linkedin.com/feed/?shareActive=true',
};

const isTikTokDraft = (pp: PlatformPost) => pp.platform === 'tiktok' && pp.metadata?.post_mode === 'draft';

/** Asks TikTok where a post stands (still processing, in the inbox, posted) every 15 s while `active`. */
function useTikTokStatusSync(postId: string | undefined, active: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!active || !postId) return;
    const check = async () => {
      await supabase.functions.invoke('tiktok-post-status', { body: { post_id: postId } });
      qc.invalidateQueries({ queryKey: ['post', postId] });
      qc.invalidateQueries({ queryKey: ['posts'] });
    };
    const timer = setInterval(check, 15000);
    check();
    return () => clearInterval(timer);
  }, [active, postId, qc]);
}

/** The text of a channel: its own text if it has one, then the hashtags (same as the server). */
function channelText(post: Post, pp: PlatformPost): string {
  const custom = pp.metadata?.custom_caption;
  const base = typeof custom === 'string' && custom.trim() ? custom : post.caption;
  return `${base}\n\n${post.hashtags.join(' ')}`.trim();
}

function extension(type: string, url: string): string {
  const fromUrl = url.split('?')[0].match(/\.([a-z0-9]{2,5})$/i)?.[1];
  if (fromUrl) return fromUrl.toLowerCase();
  return type.startsWith('video') ? 'mp4' : 'jpg';
}

/** Loads the post's media as files once, so tapping "Publish" can open the share sheet right away. */
function usePostFiles(post: Post) {
  const { data: library } = useMediaAssets();
  const urls = useMemo(() => {
    const extras = post.extraMediaIds.map((id) => library?.find((a) => a.id === id)).filter(Boolean);
    return [post.media, ...extras].filter((m): m is NonNullable<typeof m> => !!m).map((m) => ({ url: m.url, type: m.type }));
  }, [post, library]);
  const [files, setFiles] = useState<File[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!urls.length) {
      setFiles([]);
      return;
    }
    Promise.all(
      urls.map(async (m, i) => {
        const blob = await (await fetch(m.url)).blob();
        const type = blob.type || (m.type === 'video' ? 'video/mp4' : 'image/jpeg');
        return new File([blob], `postflow-${i + 1}.${extension(type, m.url)}`, { type });
      })
    )
      .then((f) => !cancelled && setFiles(f))
      .catch(() => !cancelled && setFiles([]));
    return () => {
      cancelled = true;
    };
  }, [urls]);
  return { urls, files };
}

function download(file: File) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

function ChannelRow({ post, pp, files }: { post: Post; pp: PlatformPost; files: File[] | null }) {
  const { t } = useTranslation();
  const labelOf = useChannelLabel();
  const confirm = useConfirmPublished();
  const Icon = PlatformIcons[pp.platform];
  const text = channelText(post, pp);
  const done = pp.status === 'published';
  const canShareFiles = !!files?.length && typeof navigator.canShare === 'function' && navigator.canShare({ files });

  const copy = async (silent = false) => {
    try {
      await navigator.clipboard.writeText(text);
      if (!silent) toast.success(t('Text copied'));
      return true;
    } catch {
      if (!silent) toast.error(t('Could not copy the text'));
      return false;
    }
  };

  const publish = async () => {
    // Copy first (Instagram never accepts text from the share sheet), then share the media to the app.
    const copied = copy(true);
    if (canShareFiles) {
      try {
        await navigator.share({ files: files! });
        if (await copied) toast.success(t('Text copied: paste it as the caption, then post.'), { duration: 8000 });
        return;
      } catch (e) {
        if ((e as DOMException)?.name === 'AbortError') return;
        // Some apps refuse several files at once: save them instead
      }
    }
    if (pp.platform === 'twitter' && !files?.length) {
      window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      return;
    }
    files?.forEach(download);
    await copied;
    toast.success(
      files?.length
        ? t('Media saved and text copied. Open the app, pick the media and paste the text.')
        : t('Text copied. Open the app and paste it.'),
      { duration: 8000 }
    );
    window.open(APP_LINKS[pp.platform], '_blank', 'noopener');
  };

  const markDone = async () => {
    try {
      await confirm.mutateAsync(pp.id!);
      toast.success(t('Marked as published'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Could not save'));
    }
  };

  const header = (
    <div className="flex items-center gap-2">
      <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full', PLATFORM_TILE[pp.platform])}>
        <Icon className="h-3.5 w-3.5" />
      </span>
      <p className="min-w-0 flex-1 truncate text-sm font-semibold">{labelOf(pp)}</p>
      {done && (
        <span className="flex items-center gap-1 text-xs font-medium text-success">
          <CheckCircle2 className="h-3.5 w-3.5" /> {t('Published')}
        </span>
      )}
    </div>
  );

  // TikTok draft: already in the creator's TikTok inbox, nothing to copy or save
  if (isTikTokDraft(pp)) {
    return (
      <div className={cn('rounded-xl border p-3', done ? 'border-success/30 bg-success/5' : 'border-border/80')}>
        {header}
        {!done && (
          <>
            <p className="mt-2 flex gap-2 text-sm text-muted-foreground">
              <Music2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              {t('Your draft is in your TikTok inbox. Open TikTok, tap the notification, add a song and post it. This page updates once it is live.')}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button className="gap-1.5" asChild>
                <a href="https://www.tiktok.com/" target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" /> {t('Open TikTok')}
                </a>
              </Button>
            </div>
            <Button variant="secondary" className="mt-2 w-full gap-1.5" disabled={confirm.isPending} onClick={markDone}>
              {confirm.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              {t("I've published it")}
            </Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className={cn('rounded-xl border p-3', done ? 'border-success/30 bg-success/5' : 'border-border/80')}>
      <div className="flex items-center gap-2">
        <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full', PLATFORM_TILE[pp.platform])}>
          <Icon className="h-3.5 w-3.5" />
        </span>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{labelOf(pp)}</p>
        {done && (
          <span className="flex items-center gap-1 text-xs font-medium text-success">
            <CheckCircle2 className="h-3.5 w-3.5" /> {t('Published')}
          </span>
        )}
      </div>
      <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm text-muted-foreground">{text}</p>
      {!done && (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button className="gap-1.5" onClick={publish} disabled={files === null}>
              {files === null ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {t('Publish on {{platform}}', { platform: labelOf({ platform: pp.platform, accountId: null }) })}
            </Button>
            <Button variant="outline" className="gap-1.5" onClick={() => copy()}>
              <Copy className="h-4 w-4" /> {t('Copy text')}
            </Button>
            {!!files?.length && (
              <Button variant="outline" className="gap-1.5" onClick={() => files.forEach(download)}>
                <Download className="h-4 w-4" /> {files.length > 1 ? t('Save {{count}} media', { count: files.length }) : t('Save media')}
              </Button>
            )}
            <Button variant="ghost" className="gap-1.5" asChild>
              <a href={APP_LINKS[pp.platform]} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" /> {t('Open the app')}
              </a>
            </Button>
          </div>
          <Button variant="secondary" className="mt-2 w-full gap-1.5" disabled={confirm.isPending} onClick={markDone}>
            {confirm.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            {t("I've published it")}
          </Button>
        </>
      )}
    </div>
  );
}

function PostCard({ post, highlight }: { post: Post; highlight?: boolean }) {
  const { t } = useTranslation();
  const { timeFmt } = usePreferences();
  const { urls, files } = usePostFiles(post);
  const channels = post.platformPosts.filter((pp) => pp.status === 'awaiting_confirmation' || (highlight && pp.status === 'published'));
  const when = post.scheduledAt ?? post.createdAt;
  // Marks a TikTok draft published as soon as the creator posts it from the app
  useTikTokStatusSync(post.id, post.platformPosts.some((pp) => isTikTokDraft(pp) && pp.status === 'awaiting_confirmation'));

  return (
    <div className={cn('rounded-2xl border bg-card p-4 shadow-soft', highlight ? 'border-primary/50' : 'border-border/80')}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{format(new Date(when), `EEE d MMM, ${timeFmt}`)}</p>
        <Link to={`/post/${post.id}`} className="text-xs font-medium text-primary hover:underline">
          {t('View post')}
        </Link>
      </div>
      {urls.length > 0 && (
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {urls.map((m) =>
            m.type === 'video' ? (
              <video key={m.url} src={m.url} className="h-40 shrink-0 rounded-xl bg-muted object-cover" controls playsInline muted />
            ) : (
              <img key={m.url} src={m.url} alt="" className="h-40 shrink-0 rounded-xl bg-muted object-cover" />
            )
          )}
        </div>
      )}
      <div className="mt-3 space-y-2">
        {channels.map((pp) => (
          <ChannelRow key={pp.id} post={post} pp={pp} files={files} />
        ))}
      </div>
    </div>
  );
}

export default function ToPublish() {
  const { t } = useTranslation();
  const { id } = useParams();
  const awaiting = useAwaitingPosts();
  const { data: focused } = usePost(id);
  const others = awaiting.filter((p) => p.id !== id);
  // Right after "Publish now" the channels are still being processed: refresh until they are ready
  const qc = useQueryClient();
  const processing = !!focused?.platformPosts.some((pp) => pp.status === 'pending' || pp.status === 'publishing');
  // A TikTok draft still uploading after publish-post returned: TikTok's status tells when it reaches the inbox
  useTikTokStatusSync(id, !!focused?.platformPosts.some((pp) => isTikTokDraft(pp) && pp.status === 'publishing'));
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(() => {
      qc.invalidateQueries({ queryKey: ['post', id] });
      qc.invalidateQueries({ queryKey: ['posts'] });
    }, 2000);
    return () => clearInterval(timer);
  }, [processing, qc, id]);
  const showFocused = focused && focused.platformPosts.some((pp) => pp.status === 'awaiting_confirmation' || pp.status === 'published');
  const focusedDone = focused && !focused.platformPosts.some((pp) => pp.status === 'awaiting_confirmation');
  const mobile = typeof navigator !== 'undefined' && /android|iphone|ipad|ipod/i.test(navigator.userAgent);

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-2xl space-y-5">
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl lg:text-3xl">{t('To publish')}</h1>
          <p className="mt-1 text-sm text-muted-foreground sm:text-base">
            {t('Posts for channels PostFlow Pro reminds you about. Publish them from your phone in a few taps, then mark them as published.')}
          </p>
        </div>

        <PushSetup />

        {!mobile && (awaiting.length > 0 || showFocused) && (
          <p className="flex items-start gap-2 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0" />
            {t('Tip: open this page on your phone. "Publish" then sends the media straight to the app, with the text ready to paste.')}
          </p>
        )}

        {showFocused && focusedDone && (
          <p className="flex items-center gap-2 rounded-xl bg-success/10 p-3 text-sm font-medium text-success">
            <PartyPopper className="h-4 w-4" /> {t('All done for this post!')}
          </p>
        )}
        {showFocused && <PostCard post={focused} highlight />}

        {others.map((p) => (
          <PostCard key={p.id} post={p} />
        ))}

        {processing && !showFocused && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> {t('Preparing your post…')}
          </p>
        )}

        {!showFocused && !processing && others.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border p-8 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-success" />
            <p className="mt-2 font-semibold">{t('Nothing to publish right now')}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {t('When a post for a reminder channel is due, it shows up here and you get a notification.')}
            </p>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
