import { useTranslation } from 'react-i18next';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from '@/lib/dates';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  CalendarClock,
  Undo2,
  ChevronDown,
  Clock,
  Hash,
  Link2,
  Camera,
  Type,
  ImagePlus,
  Images,
  FileText,
  Loader2,
  Plus,
  Send,
  X,
  Zap,
} from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { TikTokConsent, TikTokSettings, type TikTokMetadata } from '@/components/TikTokSettings';
import { YouTubeSettings, type YouTubeMetadata } from '@/components/YouTubeSettings';
import { MetaSettings, type MetaMetadata } from '@/components/MetaSettings';
import { TwitterSettings, type TwitterMetadata } from '@/components/TwitterSettings';
import { MediaThumb } from '@/components/MediaThumb';
import { useTikTokCreatorInfo } from '@/hooks/useTikTokSettings';
import { useAccounts } from '@/hooks/useAccounts';
import { usePosts, useSavePost } from '@/hooks/usePosts';
import { useMediaAssets, useUploadMedia } from '@/hooks/useMediaAssets';
import { nextAvailableSlot, usePostingSchedule, DEFAULT_SCHEDULE } from '@/hooks/usePostingSchedule';
import { PLATFORM_CONFIG, type MediaAsset, type Platform } from '@/types/post';
import { cn } from '@/lib/utils';
import { PostPreview } from './PostPreview';
import { TagPicker } from '@/components/TagPicker';
import { usePreferences, useSnippets } from '@/hooks/useWorkspace';
import type { ComposerOptions } from './ComposerContext';
import { useCurrentWorkspace } from '@/contexts/WorkspaceContext';
import { useAuth } from '@/contexts/AuthContext';
import { useMemberNames } from '@/hooks/useTeam';
import { parseHashtags, useHashtagGroups, useShortenLinks } from '@/hooks/useContentTools';
import { StockPhotoPicker } from './StockPhotoPicker';
import { AiAssistMenu } from './AiAssistMenu';

type ScheduleMode = 'queue' | 'now' | 'custom';

/** Carousels: up to 10 images. A video is always on its own. */
const MAX_MEDIA = 10;

const CHAR_LIMITS: Partial<Record<Platform, number>> = {
  instagram: 2200,
  tiktok: 2200,
  facebook: 63206,
  twitter: 280,
};

/** Either a freshly picked file or an asset already in the library. */
type ComposerMedia =
  | { kind: 'file'; file: File; url: string; type: 'image' | 'video'; duration?: number }
  | { kind: 'asset'; asset: MediaAsset; url: string; type: 'image' | 'video' };

function toLocalInput(d: Date) {
  return format(d, "yyyy-MM-dd'T'HH:mm");
}

export function ComposerDialog({
  open,
  onOpenChange,
  options,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: ComposerOptions;
}) {
  const navigate = useNavigate();
  const editing = options.post;

  const [caption, setCaption] = useState(editing?.caption ?? options.initialCaption ?? '');
  const [hashtags, setHashtags] = useState((editing?.hashtags ?? []).join(', '));
  const [selected, setSelected] = useState<Platform[]>(editing?.platformPosts.map((pp) => pp.platform) ?? []);
  const [mediaList, setMediaList] = useState<ComposerMedia[]>(() => {
    const asset = editing?.media ?? options.initialMedia;
    return asset ? [{ kind: 'asset', asset, url: asset.url, type: asset.type }] : [];
  });
  const media = mediaList[0] ?? null;
  const [extrasLoaded, setExtrasLoaded] = useState(!editing?.extraMediaIds?.length);
  const [stockOpen, setStockOpen] = useState(false);
  // Text written for one channel only (replaces the main caption there).
  const [customText, setCustomText] = useState<Partial<Record<Platform, string>>>(() =>
    Object.fromEntries(
      (editing?.platformPosts ?? [])
        .filter((pp) => typeof pp.metadata?.custom_caption === 'string')
        .map((pp) => [pp.platform, pp.metadata!.custom_caption as string])
    )
  );
  const [platformMetadata, setPlatformMetadata] = useState<Record<string, unknown>>(() =>
    Object.fromEntries((editing?.platformPosts ?? []).map((pp) => [pp.platform, pp.metadata ?? {}]))
  );
  const initialDate = options.scheduledAt ?? (editing?.scheduledAt ? new Date(editing.scheduledAt) : undefined);
  const { prefs, timeFmt } = usePreferences();
  const { can } = useCurrentWorkspace();
  const { user } = useAuth();
  const memberNames = useMemberNames();
  // An approver opening a contributor's submission: approving = scheduling or publishing it.
  const reviewing = editing?.status === 'pending_approval' && can.publish;
  const submittedBy = editing?.createdBy && editing.createdBy !== user?.id ? memberNames.get(editing.createdBy) : null;
  const { t } = useTranslation();
  const [mode, setMode] = useState<ScheduleMode>(initialDate ? 'custom' : prefs.defaultPostingAction);
  const [tagIds, setTagIds] = useState<string[]>(editing?.tagIds ?? options.initialTagIds ?? []);
  const { data: snippets } = useSnippets();
  const [customAt, setCustomAt] = useState<string>(initialDate ? toLocalInput(initialDate) : '');
  const [previewPlatform, setPreviewPlatform] = useState<Platform | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const { data: accounts } = useAccounts();
  const { data: posts } = usePosts();
  const { data: schedule } = usePostingSchedule();
  const { data: library } = useMediaAssets();
  const { data: tiktokCreatorInfo, isError: tiktokUnavailable } = useTikTokCreatorInfo();
  const savePost = useSavePost();
  const uploadMedia = useUploadMedia();

  const connected = accounts?.filter((a) => a.connected) ?? [];
  const nameFor = (p: Platform) => connected.find((a) => a.platform === p)?.username ?? '';
  const hashtagList = useMemo(
    () =>
      hashtags
        .split(/[,\s]+/)
        .map((h) => h.trim())
        .filter(Boolean)
        .map((h) => (h.startsWith('#') ? h : `#${h}`)),
    [hashtags]
  );
  const nextSlot = useMemo(
    () => nextAvailableSlot(schedule ?? DEFAULT_SCHEDULE, (posts ?? []).filter((p) => p.id !== editing?.id)),
    [schedule, posts, editing?.id]
  );
  const activePreview = previewPlatform && selected.includes(previewPlatform) ? previewPlatform : selected[0] ?? null;
  const fullText = `${caption}${hashtagList.length ? ` ${hashtagList.join(' ')}` : ''}`;
  const busy = savePost.isPending || uploadMedia.isPending;
  const { data: hashtagGroups } = useHashtagGroups();
  const shortenLinks = useShortenLinks();
  const textFor = (p: Platform) => customText[p] ?? caption;
  const fullTextFor = (p: Platform) => `${textFor(p)}${hashtagList.length ? ` ${hashtagList.join(' ')}` : ''}`;
  const igFormat = (platformMetadata.instagram as MetaMetadata | undefined)?.ig_format ?? 'feed';

  // Editing a carousel: bring back the other images once the library is loaded.
  useEffect(() => {
    if (extrasLoaded || !library || !editing) return;
    const extras = editing.extraMediaIds
      .map((id) => library.find((a) => a.id === id))
      .filter((a): a is MediaAsset => !!a)
      .map((asset) => ({ kind: 'asset' as const, asset, url: asset.url, type: asset.type }));
    setMediaList((l) => [...l, ...extras]);
    setExtrasLoaded(true);
  }, [extrasLoaded, library, editing]);

  /** Images stack up into a carousel; a video replaces everything (and is replaced by an image). */
  const addMedia = (item: ComposerMedia) =>
    setMediaList((list) => {
      if (item.type === 'video' || list.some((m) => m.type === 'video')) return [item];
      if (list.some((m) => m.kind === 'asset' && item.kind === 'asset' && m.asset.id === item.asset.id)) return list;
      if (list.length >= MAX_MEDIA) {
        toast.error(t('Up to {{count}} images per post', { count: MAX_MEDIA }));
        return list;
      }
      return [...list, item];
    });
  const canAddMore = !mediaList.some((m) => m.type === 'video') && mediaList.length < MAX_MEDIA;

  const addHashtags = (tags: string[]) => setHashtags((h) => parseHashtags(`${h} ${tags.join(' ')}`).join(' '));

  const onShorten = async () => {
    try {
      const main = await shortenLinks.mutateAsync(caption);
      let count = main.count;
      setCaption(main.text);
      for (const [p, text] of Object.entries(customText)) {
        if (!text) continue;
        const r = await shortenLinks.mutateAsync(text);
        count += r.count;
        setCustomText((c) => ({ ...c, [p]: r.text }));
      }
      if (count) toast.success(t('{{count}} link(s) shortened. Clicks are counted in Settings → Short links.', { count }));
      else toast.info(t('No long link found in your text.'));
    } catch {
      toast.error(t('Could not shorten the links'));
    }
  };

  const toggle = (p: Platform) =>
    setSelected((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));

  const handleFile = (file: File) => {
    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');
    if (!isImage && !isVideo) {
      toast.error(t('Please upload an image or video file'));
      return;
    }
    const url = URL.createObjectURL(file);
    const next: ComposerMedia = { kind: 'file', file, url, type: isImage ? 'image' : 'video' };
    if (isVideo) {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.onloadedmetadata = () =>
        setMediaList((list) => list.map((m) => (m.kind === 'file' && m.file === file ? { ...m, duration: v.duration } : m)));
      v.src = url;
    }
    addMedia(next);
  };

  const setMeta = useCallback((platform: string, meta: unknown) => {
    setPlatformMetadata((prev) => ({ ...prev, [platform]: meta }));
  }, []);
  const onTikTok = useCallback((m: TikTokMetadata) => setMeta('tiktok', m), [setMeta]);
  const onYouTube = useCallback((m: YouTubeMetadata) => setMeta('youtube', m), [setMeta]);
  const onTwitter = useCallback((m: TwitterMetadata) => setMeta('twitter', m), [setMeta]);
  const onFacebook = useCallback((m: MetaMetadata) => setMeta('facebook', m), [setMeta]);
  const onInstagram = useCallback((m: MetaMetadata) => setMeta('instagram', m), [setMeta]);

  /** Returns an error message, or null when the post can go out. */
  const validate = (): string | null => {
    if (!caption.trim()) return t('Please write a caption');
    if (selected.length === 0) return t('Select at least one channel');
    for (const p of selected) {
      const limit = CHAR_LIMITS[p];
      if (limit && fullTextFor(p).length > limit) return t('{{platform}} allows up to {{limit}} characters', { platform: PLATFORM_CONFIG[p].label, limit });
    }
    if (selected.includes('tiktok')) {
      const meta = platformMetadata.tiktok as TikTokMetadata | undefined;
      if (media?.type !== 'video') return t('TikTok only supports videos. Add a video or unselect TikTok.');
      if (tiktokUnavailable) return t('TikTok cannot accept a post from this account right now. Please try again later.');
      if (tiktokCreatorInfo?.daily_user_posting_limit?.remaining_posts === 0) return t('TikTok daily posting limit reached. Try again tomorrow.');
      if (!meta?.privacy_level) return t('Please select a privacy level for TikTok');
      const d = meta.content_disclosure_info;
      if (d && !d.brand_organic && !d.brand_content) return t('Select at least one branded content option for TikTok');
      const max = tiktokCreatorInfo?.max_video_post_duration_sec || 600;
      if (media.kind === 'file' && media.duration && media.duration > max) return t('TikTok videos cannot exceed {{count}} minutes', { count: Math.floor(max / 60) });
    }
    if (selected.includes('facebook') && !(platformMetadata.facebook as MetaMetadata | undefined)?.page_id)
      return t('Please select the Facebook Page to publish to');
    if (selected.includes('instagram')) {
      if (!(platformMetadata.instagram as MetaMetadata | undefined)?.ig_account_id) return t('Please select the Instagram account to publish to');
      if (!media) return t('Instagram requires an image or a video');
      const isJpeg =
        media.kind === 'file' ? media.file.type === 'image/jpeg' : /\.jpe?g(\?|$)/i.test(media.url);
      const allJpeg = mediaList.every(
        (m) => m.type === 'video' || (m.kind === 'file' ? m.file.type === 'image/jpeg' : /\.jpe?g(\?|$)/i.test(m.url))
      );
      if (media.type === 'image' && (!isJpeg || !allJpeg)) return t('Instagram only supports JPEG images. Please use a .jpg file.');
      if (igFormat === 'story' && mediaList.length > 1) return t('An Instagram Story holds one image or video. Remove the extra images or choose Post.');
    }
    return null;
  };

  const resolveMediaIds = async (): Promise<string[]> => {
    const ids: string[] = [];
    for (const m of mediaList) ids.push(m.kind === 'asset' ? m.asset.id : (await uploadMedia.mutateAsync(m.file)).id);
    return ids;
  };

  const submit = async (kind: 'draft' | 'approval' | ScheduleMode, sentBack = false) => {
    if (kind !== 'draft') {
      const err = validate();
      if (err) return toast.error(err);
    }
    let scheduledAt: Date | undefined;
    if (kind === 'queue') {
      if (!nextSlot) return toast.error(t('No free slot in your posting schedule. Pick a date instead.'));
      scheduledAt = nextSlot;
    }
    if (kind === 'custom') {
      if (!customAt) return toast.error(t('Pick a date and time'));
      scheduledAt = new Date(customAt);
      if (scheduledAt.getTime() < Date.now() + 60_000) return toast.error(t('Pick a time in the future'));
    }
    try {
      const mediaIds = await resolveMediaIds();
      const metadataWithText = Object.fromEntries(
        selected.map((p) => {
          const own = customText[p]?.trim();
          const base = { ...((platformMetadata[p] as Record<string, unknown>) ?? {}) };
          delete base.custom_caption;
          return [p, own ? { ...base, custom_caption: own } : base];
        })
      );
      const saved = await savePost.mutateAsync({
        id: editing?.id,
        caption,
        hashtags: hashtagList,
        platforms: selected,
        mediaId: mediaIds[0] ?? null,
        extraMediaIds: mediaIds.slice(1),
        platformMetadata: metadataWithText,
        mode: kind === 'draft' ? 'draft' : kind === 'approval' ? 'approval' : kind === 'now' ? 'now' : 'schedule',
        scheduledAt: scheduledAt?.toISOString(),
        tagIds,
      });
      options.onSaved?.(saved.id);
      if (kind === 'draft') toast.success(sentBack ? t('Sent back to drafts') : t('Draft saved'));
      else if (kind === 'approval') toast.success(t('Submitted for approval'));
      else if (kind === 'now') {
        toast.success(t('Publishing to {{count}} channel(s)…', { count: selected.length }));
        if (selected.includes('tiktok')) {
          toast.info(t('TikTok may take a few minutes to process your video before it shows on your profile.'), { duration: 8000 });
        }
      } else toast.success(t('Scheduled for {{date}}', { date: format(scheduledAt!, `EEE d MMM, ${timeFmt}`) }));
      onOpenChange(false);
      navigate(`/history?tab=${kind === 'draft' ? 'drafts' : kind === 'approval' ? 'approvals' : kind === 'now' ? 'sent' : 'queue'}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Could not save the post'));
    }
  };

  const tiktokMeta = selected.includes('tiktok') ? (platformMetadata.tiktok as TikTokMetadata | undefined) : undefined;
  const tiktokDisclosureMissing =
    !!tiktokMeta?.content_disclosure_info && !tiktokMeta.content_disclosure_info.brand_organic && !tiktokMeta.content_disclosure_info.brand_content;
  const tiktokBlocked = selected.includes('tiktok') && (tiktokUnavailable || tiktokDisclosureMissing);
  const blockedReason = tiktokDisclosureMissing
    ? t('You need to indicate if your content promotes yourself, a third party, or both.')
    : tiktokUnavailable
      ? t('TikTok cannot accept a post from this account right now. Please try again later.')
      : undefined;

  const primaryLabel =
    mode === 'now'
      ? t('Publish now')
      : mode === 'queue'
        ? nextSlot
          ? `${t('Add to queue')} · ${format(nextSlot, `EEE ${timeFmt}`)}`
          : t('Add to queue')
        : t('Schedule post');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[92vh] max-h-[860px] w-[96vw] max-w-6xl flex-col gap-0 overflow-hidden rounded-3xl p-0 [&>button]:hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/80 px-6 py-4">
          <DialogTitle className="text-lg font-semibold">{editing ? t('Edit post') : t('Create post')}</DialogTitle>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onOpenChange(false)} aria-label={t('Close')}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="grid min-h-0 flex-1 md:grid-cols-[minmax(0,1fr)_380px]">
          {/* Editor */}
          <div className="min-h-0 space-y-5 overflow-y-auto p-6">
            {/* Channels */}
            <div className="flex flex-wrap items-center gap-2">
              {connected.map((a) => {
                const Icon = PlatformIcons[a.platform];
                const on = selected.includes(a.platform);
                return (
                  <button
                    key={a.id}
                    onClick={() => toggle(a.platform)}
                    title={`${PLATFORM_CONFIG[a.platform].label}${a.username ? ` · ${a.username}` : ''}`}
                    className={cn(
                      'relative flex h-10 w-10 items-center justify-center rounded-full transition',
                      PLATFORM_TILE[a.platform],
                      on ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : 'opacity-40 grayscale hover:opacity-80 hover:grayscale-0'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                );
              })}
              <button
                onClick={() => {
                  onOpenChange(false);
                  navigate('/accounts');
                }}
                title={t('Connect a channel')}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-muted-foreground/40 text-muted-foreground hover:text-foreground"
              >
                <Plus className="h-4 w-4" />
              </button>
              {connected.length === 0 && (
                <span className="text-sm text-muted-foreground">{t('Connect a channel to choose where this post goes.')}</span>
              )}
              <TagPicker value={tagIds} onChange={setTagIds} className="ml-auto" />
            </div>

            {/* Text + media box */}
            <div
              className={cn(
                'rounded-2xl border bg-card transition-colors focus-within:border-foreground/30',
                dragActive ? 'border-primary bg-accent/40' : 'border-border'
              )}
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                Array.from(e.dataTransfer.files).forEach(handleFile);
              }}
            >
              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder={t('What would you like to share?')}
                className="min-h-[160px] w-full resize-none rounded-t-2xl bg-transparent p-4 text-[15px] leading-relaxed outline-none placeholder:text-muted-foreground"
                autoFocus
              />
              <div className="flex flex-wrap items-end gap-3 px-4 pb-4">
                {mediaList.map((m, i) => (
                  <div key={m.kind === 'asset' ? m.asset.id : m.url} className="relative h-28 w-28 overflow-hidden rounded-xl border border-border">
                    {m.kind === 'asset' ? (
                      <MediaThumb media={m.asset} className="h-full w-full" />
                    ) : m.type === 'image' ? (
                      <img src={m.url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <video src={m.url} className="h-full w-full object-cover" muted />
                    )}
                    {mediaList.length > 1 && (
                      <span className="absolute left-1 top-1 rounded-full bg-black/60 px-1.5 text-[10px] font-semibold text-white">{i + 1}</span>
                    )}
                    <button
                      onClick={() => setMediaList((l) => l.filter((_, j) => j !== i))}
                      className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white"
                      aria-label={t('Remove media')}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {canAddMore && (
                  <>
                    <label className="flex h-28 w-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-center text-[11px] text-muted-foreground transition hover:border-foreground/40 hover:text-foreground">
                      <ImagePlus className="h-5 w-5" />
                      {mediaList.length ? t('Add an image') : t('Drag & drop or select a file')}
                      <input
                        type="file"
                        accept={mediaList.length ? 'image/*' : 'image/*,video/*'}
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          Array.from(e.target.files ?? []).forEach(handleFile);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {(library?.length ?? 0) > 0 && (
                      <Popover>
                        <PopoverTrigger className="flex h-28 w-28 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-[11px] text-muted-foreground transition hover:border-foreground/40 hover:text-foreground">
                          <Images className="h-5 w-5" />
                          {t('From library')}
                        </PopoverTrigger>
                        <PopoverContent align="start" className="w-80 rounded-2xl p-3">
                          <p className="mb-2 text-xs font-semibold text-muted-foreground">{t('Media library')}</p>
                          <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto">
                            {library!
                              .filter((asset) => !mediaList.length || asset.type === 'image')
                              .map((asset) => (
                                <button
                                  key={asset.id}
                                  onClick={() => addMedia({ kind: 'asset', asset, url: asset.url, type: asset.type })}
                                  className="aspect-square overflow-hidden rounded-lg border border-border hover:ring-2 hover:ring-primary"
                                >
                                  <MediaThumb media={asset} className="h-full w-full" />
                                </button>
                              ))}
                          </div>
                        </PopoverContent>
                      </Popover>
                    )}
                    <button
                      type="button"
                      onClick={() => setStockOpen(true)}
                      className="flex h-28 w-28 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-[11px] text-muted-foreground transition hover:border-foreground/40 hover:text-foreground"
                    >
                      <Camera className="h-5 w-5" />
                      {t('Free photos')}
                    </button>
                  </>
                )}
                {mediaList.length > 1 && (
                  <p className="w-full text-[11px] text-muted-foreground">{t('{{count}} images: published as a carousel on Instagram and as an album on Facebook.', { count: mediaList.length })}</p>
                )}
                <div className="ml-auto flex flex-wrap justify-end gap-1.5 text-[11px] text-muted-foreground">
                  {selected
                    .filter((p) => CHAR_LIMITS[p])
                    .map((p) => {
                      const left = CHAR_LIMITS[p]! - fullTextFor(p).length;
                      const Icon = PlatformIcons[p];
                      return (
                        <span
                          key={p}
                          className={cn('flex items-center gap-1 rounded-full bg-muted px-2 py-0.5', left < 0 && 'bg-destructive/10 text-destructive')}
                        >
                          <Icon className="h-3 w-3" /> {left}
                        </span>
                      );
                    })}
                  {selected.length === 0 && <span>{t('{{count}} characters', { count: fullText.length })}</span>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-border/80 px-4 py-2.5">
                <Hash className="h-4 w-4 text-muted-foreground" />
                <Input
                  value={hashtags}
                  onChange={(e) => setHashtags(e.target.value)}
                  placeholder={t('Add hashtags, separated by commas or spaces')}
                  className="h-8 min-w-[180px] flex-1 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                />
                <AiAssistMenu
                  caption={caption}
                  platforms={selected}
                  onCaption={setCaption}
                  onHashtags={addHashtags}
                  onAdapt={(p, text) => setCustomText((c) => ({ ...c, [p]: text }))}
                />
                <Popover>
                  <PopoverTrigger className="flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground">
                    <Hash className="h-3.5 w-3.5" /> {t('Hashtag groups')}
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-72 rounded-2xl p-2">
                    {(hashtagGroups?.length ?? 0) === 0 ? (
                      <p className="p-2 text-xs text-muted-foreground">
                        {t('No hashtag groups yet. Create sets you use often in Settings → Hashtags.')}
                      </p>
                    ) : (
                      hashtagGroups!.map((g) => (
                        <button
                          key={g.id}
                          onClick={() => addHashtags(g.hashtags)}
                          className="block w-full rounded-lg px-2 py-1.5 text-left hover:bg-muted"
                        >
                          <p className="text-sm font-semibold">{g.name}</p>
                          <p className="line-clamp-1 text-xs text-primary">{g.hashtags.join(' ')}</p>
                        </button>
                      ))
                    )}
                  </PopoverContent>
                </Popover>
                <button
                  type="button"
                  onClick={onShorten}
                  disabled={shortenLinks.isPending}
                  className="flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-50"
                  title={t('Replace the links in your text with short links that count clicks')}
                >
                  {shortenLinks.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />} {t('Shorten links')}
                </button>
                <Popover>
                  <PopoverTrigger className="flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground">
                    <FileText className="h-3.5 w-3.5" /> {t('Snippets')}
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-72 rounded-2xl p-2">
                    {(snippets?.length ?? 0) === 0 ? (
                      <p className="p-2 text-xs text-muted-foreground">
                        {t('No snippets yet. Save reusable text (signatures, links, disclaimers) in Settings → Snippets.')}
                      </p>
                    ) : (
                      snippets!.map((sn) => (
                        <button
                          key={sn.id}
                          onClick={() => setCaption((c) => (c ? `${c}${c.endsWith('\n') ? '' : '\n\n'}${sn.body}` : sn.body))}
                          className="block w-full rounded-lg px-2 py-1.5 text-left hover:bg-muted"
                        >
                          <p className="text-sm font-semibold">{sn.name}</p>
                          <p className="line-clamp-1 text-xs text-muted-foreground">{sn.body}</p>
                        </button>
                      ))
                    )}
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* Text per channel */}
            {(selected.length > 1 || selected.some((p) => customText[p] !== undefined)) && (
              <div className="rounded-2xl border border-border/80 bg-card p-4">
                <div className="flex items-center gap-2">
                  <Type className="h-4 w-4 text-muted-foreground" />
                  <p className="text-sm font-semibold">{t('Text per channel')}</p>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{t('Write a different text for a channel. Hashtags are still added.')}</p>
                <div className="mt-3 space-y-3">
                  {selected.map((p) => {
                    const Icon = PlatformIcons[p];
                    const custom = customText[p] !== undefined;
                    return (
                      <div key={p}>
                        <label className="flex items-center gap-2 text-xs font-semibold">
                          <input
                            type="checkbox"
                            checked={custom}
                            onChange={(e) =>
                              setCustomText((c) => {
                                const next = { ...c };
                                if (e.target.checked) next[p] = caption;
                                else delete next[p];
                                return next;
                              })
                            }
                          />
                          <span className={cn('flex h-5 w-5 items-center justify-center rounded-full', PLATFORM_TILE[p])}>
                            <Icon className="h-2.5 w-2.5" />
                          </span>
                          {t('Custom text for {{platform}}', { platform: PLATFORM_CONFIG[p].label })}
                        </label>
                        {custom && (
                          <textarea
                            value={customText[p]}
                            onChange={(e) => setCustomText((c) => ({ ...c, [p]: e.target.value }))}
                            className="mt-2 min-h-[90px] w-full resize-y rounded-xl border border-border bg-transparent p-3 text-sm outline-none focus:border-foreground/30"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Channel-specific settings */}
            <div className="space-y-4">
              {selected.includes('facebook') && <MetaSettings platform="facebook" onChange={onFacebook} />}
              {selected.includes('instagram') && <MetaSettings platform="instagram" onChange={onInstagram} />}
              {selected.includes('tiktok') && media?.type === 'video' && <TikTokSettings onChange={onTikTok} />}
              {selected.includes('tiktok') && media?.type !== 'video' && (
                <p className="rounded-xl bg-pastel-sun/60 px-4 py-3 text-sm">{t('TikTok only supports videos — add a video to post there.')}</p>
              )}
              {selected.includes('youtube') && media?.type === 'video' && <YouTubeSettings defaultTitle={caption} onChange={onYouTube} />}
              {selected.includes('twitter') && <TwitterSettings onChange={onTwitter} />}
            </div>
          </div>

          {/* Preview */}
          <aside className="hidden min-h-0 flex-col border-l border-border/80 bg-muted/40 md:flex">
            <div className="flex items-center justify-between px-5 pt-5">
              <p className="text-sm font-semibold">{t('Preview')}</p>
              <div className="flex gap-1">
                {selected.map((p) => {
                  const Icon = PlatformIcons[p];
                  return (
                    <button
                      key={p}
                      onClick={() => setPreviewPlatform(p)}
                      className={cn(
                        'flex h-7 w-7 items-center justify-center rounded-full transition',
                        activePreview === p ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-card'
                      )}
                      title={PLATFORM_CONFIG[p].label}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              {activePreview ? (
                <PostPreview
                  platform={activePreview}
                  name={nameFor(activePreview)}
                  caption={textFor(activePreview)}
                  hashtags={hashtagList}
                  media={media ? { url: media.url, type: media.type } : null}
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground">
                  <div className="h-40 w-32 rounded-2xl border border-dashed border-border bg-card" />
                  {t("Select a channel to see your post's preview here")}
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* Footer */}
        {selected.includes('tiktok') && media?.type === 'video' && (
          <div className="border-t border-border/80 px-6 pt-3">
            <TikTokConsent meta={tiktokMeta} />
          </div>
        )}
        <div
          className={cn('flex flex-wrap items-center justify-between gap-3 px-6 py-4', !(selected.includes('tiktok') && media?.type === 'video') && 'border-t border-border/80')}
          title={blockedReason}
        >
          {reviewing ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-pastel-sun px-3 py-1 text-xs font-semibold">
                {submittedBy ? t('Submitted by {{name}} for approval', { name: submittedBy }) : t('Waiting for approval')}
              </span>
              <Button variant="ghost" onClick={() => submit('draft', true)} disabled={busy}>
                <Undo2 className="h-4 w-4" /> {t('Send back to drafts')}
              </Button>
            </div>
          ) : (
            <Button variant="ghost" onClick={() => submit('draft')} disabled={busy}>
              {t('Save draft')}
            </Button>
          )}
          {!can.publish ? (
            <Button onClick={() => submit('approval')} disabled={busy || connected.length === 0 || tiktokBlocked}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {t('Submit for approval')}
            </Button>
          ) : (
          <div className="flex flex-wrap items-center gap-2">
            {mode === 'custom' && (
              <input
                type="datetime-local"
                value={customAt}
                min={toLocalInput(new Date())}
                onChange={(e) => setCustomAt(e.target.value)}
                className="h-10 rounded-full border border-input bg-card px-4 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            )}
            <div className="flex">
              <Button
                onClick={() => submit(mode)}
                disabled={busy || connected.length === 0 || tiktokBlocked}
                className="rounded-r-none pr-4"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === 'now' ? <Send className="h-4 w-4" /> : <CalendarClock className="h-4 w-4" />}
                {primaryLabel}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button className="rounded-l-none border-l border-primary-foreground/25 px-3" disabled={busy} aria-label={t('More scheduling options')}>
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72 rounded-2xl p-1.5">
                  {[
                    { id: 'queue' as const, icon: Clock, title: t('Add to queue'), text: nextSlot ? t('Next available slot: {{date}}', { date: format(nextSlot, `EEE d MMM, ${timeFmt}`) }) : t('Use the next free posting slot') },
                    { id: 'now' as const, icon: Zap, title: t('Publish now'), text: t('Send it right away') },
                    { id: 'custom' as const, icon: CalendarClock, title: t('Set date and time'), text: t('Choose exactly when it goes out') },
                  ].map((o) => (
                    <DropdownMenuItem
                      key={o.id}
                      onClick={() => {
                        setMode(o.id);
                        if (o.id === 'custom' && !customAt) setCustomAt(toLocalInput(nextSlot ?? new Date(Date.now() + 3600_000)));
                      }}
                      className={cn('items-start gap-3 rounded-xl p-2.5', mode === o.id && 'bg-muted')}
                    >
                      <o.icon className="mt-0.5 h-4 w-4" />
                      <div>
                        <p className="text-sm font-semibold">{o.title}</p>
                        <p className="text-xs text-muted-foreground">{o.text}</p>
                      </div>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          )}
        </div>
      </DialogContent>
      {stockOpen && <StockPhotoPicker open onOpenChange={setStockOpen} onPick={handleFile} />}
    </Dialog>
  );
}
