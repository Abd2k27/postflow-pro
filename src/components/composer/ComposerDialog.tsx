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
  BellRing,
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
import { prepareSocialImage } from '@/lib/socialImage';
import { TikTokConsent, TikTokSettings, type TikTokMetadata } from '@/components/TikTokSettings';
import { YouTubeSettings, type YouTubeMetadata } from '@/components/YouTubeSettings';
import { MetaSettings, type MetaMetadata } from '@/components/MetaSettings';
import { TwitterSettings, type TwitterMetadata } from '@/components/TwitterSettings';
import { MediaThumb } from '@/components/MediaThumb';
import { useTikTokCreatorInfos } from '@/hooks/useTikTokSettings';
import { useAccounts } from '@/hooks/useAccounts';
import { usePosts, useSavePost } from '@/hooks/usePosts';
import { useMediaAssets, useUploadMedia } from '@/hooks/useMediaAssets';
import { nextAvailableSlot, usePostingSchedule, DEFAULT_SCHEDULE } from '@/hooks/usePostingSchedule';
import { PLATFORM_CONFIG, type MediaAsset, type Platform } from '@/types/post';
import { channelLabel } from '@/lib/channels';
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
  linkedin: 3000,
  youtube: 5000,
};

/** TikTok photo posts: description up to 4000 characters. Photos are turned into 1080p JPEG before sending
 *  (see prepareSocialImage); only animated GIFs and SVGs cannot be. */
const TIKTOK_PHOTO_TEXT_MAX = 4000;
const isTikTokPhotoFormat = (m: ComposerMedia) =>
  m.kind === 'file' ? !/^image\/(gif|svg\+xml)$/.test(m.file.type) : !/\.(gif|svg)(\?|$)/i.test(m.url);

/** Either a freshly picked file or an asset already in the library. */
type ComposerMedia =
  | { kind: 'file'; file: File; url: string; type: 'image' | 'video'; duration?: number }
  | { kind: 'asset'; asset: MediaAsset; url: string; type: 'image' | 'video' };

/** Gives a settings component a stable onChange bound to one account. */
function ForAccount({
  id,
  setMeta,
  children,
}: {
  id: string;
  setMeta: (id: string, meta: unknown) => void;
  children: (onChange: (meta: never) => void) => React.ReactNode;
}) {
  const onChange = useCallback((meta: unknown) => setMeta(id, meta), [id, setMeta]);
  return <>{children(onChange as (meta: never) => void)}</>;
}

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
  // Selected accounts (several accounts of one network can be selected). Settings and texts are keyed by account id.
  const channelKey = (pp: { accountId?: string | null; platform: Platform }) => pp.accountId ?? `platform:${pp.platform}`;
  const [selected, setSelected] = useState<string[]>(editing?.platformPosts.map(channelKey) ?? []);
  const [mediaList, setMediaList] = useState<ComposerMedia[]>(() => {
    const asset = editing?.media ?? options.initialMedia;
    return asset ? [{ kind: 'asset', asset, url: asset.url, type: asset.type }] : [];
  });
  const media = mediaList[0] ?? null;
  /** TikTok publishes images as a photo post (carousel), a video as a video post. */
  const tiktokPhoto = media?.type === 'image';
  const charLimit = (platform: Platform) => (platform === 'tiktok' && tiktokPhoto ? TIKTOK_PHOTO_TEXT_MAX : CHAR_LIMITS[platform]);
  const [extrasLoaded, setExtrasLoaded] = useState(!editing?.extraMediaIds?.length);
  const [stockOpen, setStockOpen] = useState(false);
  // Text written for one channel only (replaces the main caption there).
  const [customText, setCustomText] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (editing?.platformPosts ?? [])
        .filter((pp) => typeof pp.metadata?.custom_caption === 'string')
        .map((pp) => [channelKey(pp), pp.metadata!.custom_caption as string])
    )
  );
  const [platformMetadata, setPlatformMetadata] = useState<Record<string, unknown>>(() =>
    Object.fromEntries((editing?.platformPosts ?? []).map((pp) => [channelKey(pp), pp.metadata ?? {}]))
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
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const { data: accounts } = useAccounts();
  const { data: posts } = usePosts();
  const { data: schedule } = usePostingSchedule();
  const { data: library } = useMediaAssets();
  const savePost = useSavePost();
  const uploadMedia = useUploadMedia();

  const connected = useMemo(() => accounts?.filter((a) => a.connected) ?? [], [accounts]);
  // Older posts point to a network only: map them to its first account once accounts load.
  useEffect(() => {
    const remap = (k: string) => (k.startsWith('platform:') ? connected.find((a) => `platform:${a.platform}` === k)?.id ?? k : k);
    if (!selected.some((k) => remap(k) !== k)) return;
    const move = <T,>(rec: Record<string, T>) => Object.fromEntries(Object.entries(rec).map(([k, v]) => [remap(k), v]));
    setSelected((s) => s.map(remap));
    setCustomText((c) => move(c));
    setPlatformMetadata((m) => move(m));
  }, [connected, selected]);
  const selectedAccounts = connected.filter((a) => selected.includes(a.id));
  const selectedPlatforms = [...new Set(selectedAccounts.map((a) => a.platform))];
  const countOf = (p: Platform) => selectedAccounts.filter((a) => a.platform === p).length;
  // Reminder channels: PostFlow Pro notifies the team, who publish by hand (no API settings to fill in)
  const isReminder = (a: { connectionMode?: string }) => a.connectionMode === 'reminder';
  const autoAccounts = selectedAccounts.filter((a) => !isReminder(a));
  const reminderAccounts = selectedAccounts.filter(isReminder);
  const tiktokAccounts = autoAccounts.filter((a) => a.platform === 'tiktok');
  const tiktokInfos = useTikTokCreatorInfos(tiktokAccounts.map((a) => a.id));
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
  const activePreview = selectedAccounts.find((a) => a.id === previewId) ?? selectedAccounts[0] ?? null;
  const fullText = `${caption}${hashtagList.length ? ` ${hashtagList.join(' ')}` : ''}`;
  const busy = savePost.isPending || uploadMedia.isPending;
  const { data: hashtagGroups } = useHashtagGroups();
  const shortenLinks = useShortenLinks();
  const textFor = (id: string) => customText[id] ?? caption;
  const fullTextFor = (id: string) => `${textFor(id)}${hashtagList.length ? ` ${hashtagList.join(' ')}` : ''}`;
  const metaOf = <T,>(id: string) => platformMetadata[id] as T | undefined;
  /** TikTok channels sent as drafts (to pick a song in the TikTok app). */
  const tiktokDraftCount = tiktokAccounts.filter((a) => metaOf<TikTokMetadata>(a.id)?.post_mode === 'draft').length;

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

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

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

  const setMeta = useCallback((id: string, meta: unknown) => {
    setPlatformMetadata((prev) => ({ ...prev, [id]: meta }));
  }, []);

  /** Returns an error message, or null when the post can go out. */
  const validate = (): string | null => {
    if (!caption.trim()) return t('Please write a caption');
    if (selectedAccounts.length === 0) return t('Select at least one channel');
    for (const a of selectedAccounts) {
      const limit = charLimit(a.platform);
      if (limit && fullTextFor(a.id).length > limit) return t('{{platform}} allows up to {{limit}} characters', { platform: channelLabel(a), limit });
    }
    for (const a of tiktokAccounts) {
      const meta = metaOf<TikTokMetadata>(a.id);
      const info = tiktokInfos.get(a.id);
      const name = channelLabel(a);
      if (!media) return t('TikTok needs a video or images. Add some or unselect TikTok.');
      // A video is always alone (adding one replaces the images), so a TikTok post is never mixed.
      if (tiktokPhoto) {
        if (!mediaList.every(isTikTokPhotoFormat)) return t('TikTok photo posts do not support GIF or SVG images.');
      }
      if (info?.isError) return t('{{channel}}: TikTok cannot accept a post from this account right now. Please try again later.', { channel: name });
      if (info?.data?.daily_user_posting_limit?.remaining_posts === 0) return t('{{channel}}: TikTok daily posting limit reached. Try again tomorrow.', { channel: name });
      // Drafts go to the TikTok inbox: privacy and disclosure are set in the TikTok app
      if (meta?.post_mode !== 'draft' && !meta?.privacy_level) return t('{{channel}}: please select a privacy level', { channel: name });
      const d = meta?.content_disclosure_info;
      if (d && !d.brand_organic && !d.brand_content) return t('{{channel}}: select at least one branded content option', { channel: name });
      const max = info?.data?.max_video_post_duration_sec || 600;
      if (!tiktokPhoto && media.kind === 'file' && media.duration && media.duration > max) return t('TikTok videos cannot exceed {{count}} minutes', { count: Math.floor(max / 60) });
    }
    for (const a of reminderAccounts) {
      const name = channelLabel(a);
      if ((a.platform === 'tiktok' || a.platform === 'youtube') && media?.type !== 'video') return t('{{channel}}: add a video to post there.', { channel: name });
      if (a.platform === 'instagram' && !media) return t('{{channel}}: Instagram requires an image or a video', { channel: name });
    }
    for (const a of autoAccounts.filter((x) => x.platform === 'youtube')) {
      if (media?.type !== 'video') return t('YouTube only supports videos. Add a video or unselect YouTube.');
      if (!metaOf<YouTubeMetadata>(a.id)?.title?.trim()) return t('{{channel}}: please enter a video title', { channel: channelLabel(a) });
    }
    for (const a of autoAccounts.filter((x) => x.platform === 'facebook')) {
      if (!metaOf<MetaMetadata>(a.id)?.page_id) return t('Please select the Facebook Page to publish to');
    }
    for (const a of autoAccounts.filter((x) => x.platform === 'instagram')) {
      const meta = metaOf<MetaMetadata>(a.id);
      if (!meta?.ig_account_id) return t('Please select the Instagram account to publish to');
      if (!media) return t('Instagram requires an image or a video');
      const isJpeg =
        media.kind === 'file' ? media.file.type === 'image/jpeg' : /\.jpe?g(\?|$)/i.test(media.url);
      const allJpeg = mediaList.every(
        (m) => m.type === 'video' || (m.kind === 'file' ? m.file.type === 'image/jpeg' : /\.jpe?g(\?|$)/i.test(m.url))
      );
      if (media.type === 'image' && (!isJpeg || !allJpeg)) return t('Instagram only supports JPEG images. Please use a .jpg file.');
      if ((meta.ig_format ?? 'feed') === 'story' && mediaList.length > 1) return t('An Instagram Story holds one image or video. Remove the extra images or choose Post.');
    }
    return null;
  };

  const resolveMediaIds = async (): Promise<string[]> => {
    const ids: string[] = [];
    for (const m of mediaList) {
      if (m.kind === 'file') {
        // New photos are scaled down to 1080p JPEG on upload
        ids.push((await uploadMedia.mutateAsync(m.file)).id);
        continue;
      }
      // Library photos added before that (full-size, PNG…): TikTok refuses them, so post a 1080p copy
      if (tiktokAccounts.length && m.type === 'image') {
        const blob = await fetch(m.asset.url).then((r) => r.blob()).catch(() => null);
        const copy = blob && (await prepareSocialImage(blob, m.asset.name));
        if (copy) {
          ids.push((await uploadMedia.mutateAsync(copy)).id);
          continue;
        }
      }
      ids.push(m.asset.id);
    }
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
      const channels = selectedAccounts.map((a) => {
        const own = customText[a.id]?.trim();
        const base = { ...((platformMetadata[a.id] as Record<string, unknown>) ?? {}) };
        delete base.custom_caption;
        return { accountId: a.id, platform: a.platform, metadata: own ? { ...base, custom_caption: own } : base };
      });
      const saved = await savePost.mutateAsync({
        id: editing?.id,
        caption,
        hashtags: hashtagList,
        channels,
        mediaId: mediaIds[0] ?? null,
        extraMediaIds: mediaIds.slice(1),
        mode: kind === 'draft' ? 'draft' : kind === 'approval' ? 'approval' : kind === 'now' ? 'now' : 'schedule',
        scheduledAt: scheduledAt?.toISOString(),
        tagIds,
      });
      options.onSaved?.(saved.id);
      if (kind === 'draft') toast.success(sentBack ? t('Sent back to drafts') : t('Draft saved'));
      else if (kind === 'approval') toast.success(t('Submitted for approval'));
      else if (kind === 'now') {
        toast.success(t('Publishing to {{count}} channel(s)…', { count: selectedAccounts.length }));
        if (tiktokDraftCount > 0) {
          toast.info(t('TikTok: your draft is on its way to your TikTok inbox. Open TikTok to add a song and post it.'), { duration: 8000 });
        } else if (tiktokAccounts.length) {
          toast.info(
            tiktokPhoto
              ? t('TikTok may take a few minutes to process your photos before they show on your profile.')
              : t('TikTok may take a few minutes to process your video before it shows on your profile.'),
            { duration: 8000 }
          );
        }
      } else toast.success(t('Scheduled for {{date}}', { date: format(scheduledAt!, `EEE d MMM, ${timeFmt}`) }));
      onOpenChange(false);
      // Reminder channels published now: go straight to the page that sends the post to the apps
      if (kind === 'now' && (reminderAccounts.length || tiktokDraftCount > 0)) return navigate(`/publish/${saved.id}`);
      navigate(`/history?tab=${kind === 'draft' ? 'drafts' : kind === 'approval' ? 'approvals' : kind === 'now' ? 'sent' : 'queue'}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Could not save the post'));
    }
  };

  // Drafts are finished in the TikTok app, which asks for its own consent
  const tiktokMetas = tiktokAccounts.map((a) => metaOf<TikTokMetadata>(a.id)).filter((m) => m?.post_mode !== 'draft');
  // The consent covers every TikTok account: show the Branded Content Policy if any of them needs it.
  const tiktokMeta = tiktokMetas.find((m) => m?.content_disclosure_info?.brand_content) ?? tiktokMetas[0];
  const tiktokDisclosureMissing = tiktokMetas.some(
    (m) => !!m?.content_disclosure_info && !m.content_disclosure_info.brand_organic && !m.content_disclosure_info.brand_content
  );
  const tiktokUnavailable = tiktokAccounts.some((a) => tiktokInfos.get(a.id)?.isError);
  const tiktokBlocked = tiktokAccounts.length > 0 && (tiktokUnavailable || tiktokDisclosureMissing);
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
      <DialogContent className="flex h-[92vh] max-h-[860px] w-[96vw] max-w-6xl flex-col gap-0 overflow-hidden rounded-3xl p-0 max-sm:h-[100dvh] max-sm:max-h-none max-sm:w-screen max-sm:max-w-none max-sm:rounded-none max-sm:border-0 [&>button]:hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/80 px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-6 sm:py-4">
          <DialogTitle className="text-base font-semibold sm:text-lg">{editing ? t('Edit post') : t('Create post')}</DialogTitle>
          <Button variant="ghost" size="icon" className="-mr-2 h-11 w-11 sm:mr-0 sm:h-8 sm:w-8" onClick={() => onOpenChange(false)} aria-label={t('Close')}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="grid min-h-0 flex-1 md:grid-cols-[minmax(0,1fr)_380px]">
          {/* Editor */}
          <div className="min-h-0 space-y-4 overflow-y-auto p-4 sm:space-y-5 sm:p-6">
            {/* Channels */}
            <div className="flex flex-wrap items-center gap-2">
              {connected.map((a) => {
                const Icon = PlatformIcons[a.platform];
                const on = selected.includes(a.id);
                return (
                  <button
                    key={a.id}
                    onClick={() => toggle(a.id)}
                    title={channelLabel(a)}
                    aria-label={channelLabel(a)}
                    aria-pressed={on}
                    className={cn(
                      'relative flex h-10 w-10 items-center justify-center rounded-full transition',
                      a.avatarUrl ? 'bg-muted' : PLATFORM_TILE[a.platform],
                      on ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : 'opacity-40 grayscale hover:opacity-80 hover:grayscale-0'
                    )}
                  >
                    {a.avatarUrl ? (
                      <img src={a.avatarUrl} alt="" className="h-full w-full rounded-full object-cover" />
                    ) : (
                      <Icon className="h-4 w-4" />
                    )}
                    {a.avatarUrl && (
                      <span className={cn('absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full ring-2 ring-background', PLATFORM_TILE[a.platform])}>
                        <Icon className="h-2.5 w-2.5" />
                      </span>
                    )}
                    {isReminder(a) && (
                      <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-background text-primary ring-1 ring-border" title={t('Reminder channel')}>
                        <BellRing className="h-2.5 w-2.5" />
                      </span>
                    )}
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
                  <div key={m.kind === 'asset' ? m.asset.id : m.url} className="relative h-24 w-24 sm:h-28 sm:w-28 overflow-hidden rounded-xl border border-border">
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
                    <label className="flex h-24 w-24 sm:h-28 sm:w-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-center text-[11px] text-muted-foreground transition hover:border-foreground/40 hover:text-foreground">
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
                        <PopoverTrigger className="flex h-24 w-24 sm:h-28 sm:w-28 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-[11px] text-muted-foreground transition hover:border-foreground/40 hover:text-foreground">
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
                      className="flex h-24 w-24 sm:h-28 sm:w-28 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-[11px] text-muted-foreground transition hover:border-foreground/40 hover:text-foreground"
                    >
                      <Camera className="h-5 w-5" />
                      {t('Free photos')}
                    </button>
                  </>
                )}
                {mediaList.length > 1 && (
                  <p className="w-full text-[11px] text-muted-foreground">{t('{{count}} images: published as a carousel on Instagram and TikTok and as an album on Facebook.', { count: mediaList.length })}</p>
                )}
                <div className="ml-auto flex flex-wrap justify-end gap-1.5 text-[11px] text-muted-foreground">
                  {selectedAccounts
                    .filter((a) => charLimit(a.platform))
                    .map((a) => {
                      const left = charLimit(a.platform)! - fullTextFor(a.id).length;
                      const Icon = PlatformIcons[a.platform];
                      return (
                        <span
                          key={a.id}
                          title={channelLabel(a)}
                          className={cn('flex items-center gap-1 rounded-full bg-muted px-2 py-0.5', left < 0 && 'bg-destructive/10 text-destructive')}
                        >
                          <Icon className="h-3 w-3" /> {left}
                        </span>
                      );
                    })}
                  {selectedAccounts.length === 0 && <span>{t('{{count}} characters', { count: fullText.length })}</span>}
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
                  platforms={selectedPlatforms}
                  onCaption={setCaption}
                  onHashtags={addHashtags}
                  onAdapt={(p, text) =>
                    setCustomText((c) => ({ ...c, ...Object.fromEntries(selectedAccounts.filter((a) => a.platform === p).map((a) => [a.id, text])) }))
                  }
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
            {(selectedAccounts.length > 1 || selectedAccounts.some((a) => customText[a.id] !== undefined)) && (
              <div className="rounded-2xl border border-border/80 bg-card p-4">
                <div className="flex items-center gap-2">
                  <Type className="h-4 w-4 text-muted-foreground" />
                  <p className="text-sm font-semibold">{t('Text per channel')}</p>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{t('Write a different text for a channel. Hashtags are still added.')}</p>
                <div className="mt-3 space-y-3">
                  {selectedAccounts.map((a) => {
                    const p = a.platform;
                    const Icon = PlatformIcons[p];
                    const custom = customText[a.id] !== undefined;
                    return (
                      <div key={a.id}>
                        <label className="flex items-center gap-2 text-xs font-semibold">
                          <input
                            type="checkbox"
                            checked={custom}
                            onChange={(e) =>
                              setCustomText((c) => {
                                const next = { ...c };
                                if (e.target.checked) next[a.id] = caption;
                                else delete next[a.id];
                                return next;
                              })
                            }
                          />
                          <span className={cn('flex h-5 w-5 items-center justify-center rounded-full', PLATFORM_TILE[p])}>
                            <Icon className="h-2.5 w-2.5" />
                          </span>
                          {t('Custom text for {{platform}}', { platform: countOf(p) > 1 ? channelLabel(a) : PLATFORM_CONFIG[p].label })}
                        </label>
                        {custom && (
                          <textarea
                            value={customText[a.id]}
                            onChange={(e) => setCustomText((c) => ({ ...c, [a.id]: e.target.value }))}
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
              {reminderAccounts.length > 0 && (
                <p className="flex items-start gap-2 rounded-xl bg-primary/5 px-4 py-3 text-sm">
                  <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>
                    {t('Reminder: {{channels}}. At the scheduled time you get a notification, then publish it in a few taps from your phone.', {
                      channels: reminderAccounts.map(channelLabel).join(', '),
                    })}
                  </span>
                </p>
              )}
              {autoAccounts.map((a) => {
                const label = countOf(a.platform) > 1 ? channelLabel(a) : undefined;
                if (a.platform === 'facebook' || a.platform === 'instagram')
                  return (
                    <ForAccount key={a.id} id={a.id} setMeta={setMeta}>
                      {(onChange) => <MetaSettings platform={a.platform as 'facebook' | 'instagram'} accountId={a.id} accountLabel={label} onChange={onChange} />}
                    </ForAccount>
                  );
                if (a.platform === 'tiktok' && media)
                  return (
                    <ForAccount key={a.id} id={a.id} setMeta={setMeta}>
                      {(onChange) => <TikTokSettings accountId={a.id} photo={tiktokPhoto} onChange={onChange} />}
                    </ForAccount>
                  );
                if (a.platform === 'youtube' && media?.type === 'video')
                  return (
                    <ForAccount key={a.id} id={a.id} setMeta={setMeta}>
                      {(onChange) => <YouTubeSettings accountId={a.id} defaultTitle={caption} onChange={onChange} />}
                    </ForAccount>
                  );
                if (a.platform === 'twitter')
                  return (
                    <ForAccount key={a.id} id={a.id} setMeta={setMeta}>
                      {(onChange) => <TwitterSettings onChange={onChange} />}
                    </ForAccount>
                  );
                return null;
              })}
              {tiktokAccounts.length > 0 && !media && (
                <p className="rounded-xl bg-pastel-sun/60 px-4 py-3 text-sm">{t('TikTok needs a video or images — add some to post there.')}</p>
              )}
            </div>
          </div>

          {/* Preview */}
          <aside className="hidden min-h-0 flex-col border-l border-border/80 bg-muted/40 md:flex">
            <div className="flex items-center justify-between px-5 pt-5">
              <p className="text-sm font-semibold">{t('Preview')}</p>
              <div className="flex gap-1">
                {selectedAccounts.map((a) => {
                  const Icon = PlatformIcons[a.platform];
                  return (
                    <button
                      key={a.id}
                      onClick={() => setPreviewId(a.id)}
                      className={cn(
                        'flex h-7 w-7 items-center justify-center rounded-full transition',
                        activePreview?.id === a.id ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-card'
                      )}
                      title={channelLabel(a)}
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
                  platform={activePreview.platform}
                  name={activePreview.username}
                  caption={textFor(activePreview.id)}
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
        {tiktokMetas.length > 0 && !!media && (
          <div className="border-t border-border/80 px-4 pt-3 sm:px-6">
            <TikTokConsent meta={tiktokMeta} />
          </div>
        )}
        <div
          className={cn('flex flex-wrap items-center justify-between gap-3 px-6 py-4 max-sm:flex-col-reverse max-sm:items-stretch max-sm:gap-1 max-sm:px-4 max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-sm:pt-3', !(tiktokMetas.length > 0 && !!media) && 'border-t border-border/80')}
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
          <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
            {mode === 'custom' && (
              <input
                type="datetime-local"
                value={customAt}
                min={toLocalInput(new Date())}
                onChange={(e) => setCustomAt(e.target.value)}
                className="h-10 rounded-full border border-input bg-card px-4 text-sm outline-none focus:ring-2 focus:ring-ring max-sm:h-11 max-sm:w-full"
              />
            )}
            <div className="flex max-sm:w-full">
              <Button
                onClick={() => submit(mode)}
                disabled={busy || connected.length === 0 || tiktokBlocked}
                className="rounded-r-none pr-4 max-sm:h-11 max-sm:min-w-0 max-sm:flex-1"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === 'now' ? <Send className="h-4 w-4" /> : <CalendarClock className="h-4 w-4" />}
                {primaryLabel}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button className="rounded-l-none border-l border-primary-foreground/25 px-3 max-sm:h-11 max-sm:px-4" disabled={busy} aria-label={t('More scheduling options')}>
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
