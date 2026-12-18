import { useTranslation } from 'react-i18next';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTikTokCreatorInfo } from '@/hooks/useTikTokSettings';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertCircle, Info, ExternalLink, Music2, Send } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';

interface TikTokSettingsProps {
  onChange: (settings: TikTokMetadata) => void;
  /** The TikTok account this post goes to (several can be connected). */
  accountId?: string;
  /** Photo post (one or more images) instead of a video: no Duet / Stitch, a title and an "Auto add music" option. */
  photo?: boolean;
}

export interface TikTokMetadata {
  /** direct: PostFlow publishes it. draft: sent to the creator's TikTok inbox to pick a song and post it from the app. */
  post_mode?: 'direct' | 'draft';
  privacy_level?: string;
  allow_comments: boolean;
  allow_duet: boolean;
  allow_stitch: boolean;
  /** Photo posts only: TikTok adds a recommended track (the creator can change it in the app). */
  auto_add_music?: boolean;
  /** Photo posts only: title shown above the description, 90 characters at most. */
  title?: string;
  content_disclosure_info?: {
    brand_organic: boolean;
    brand_content: boolean;
  };
}

/** Set VITE_TIKTOK_DIRECT_POST_AUDITED=true once TikTok approves the Direct Post audit (public posts allowed). */
const DIRECT_POST_AUDITED = import.meta.env.VITE_TIKTOK_DIRECT_POST_AUDITED === 'true';

const PRIVACY_LABELS: Record<string, string> = {
  PUBLIC_TO_EVERYONE: 'Everyone',
  MUTUAL_FOLLOW_FRIENDS: 'Friends',
  FOLLOWER_OF_CREATOR: 'Followers',
  SELF_ONLY: 'Only me',
};

const BRANDED_PRIVATE_MSG = 'Branded content visibility cannot be set to private.';

/** TikTok photo post title limit */
export const TIKTOK_PHOTO_TITLE_MAX = 90;

export function TikTokSettings({ onChange, accountId, photo = false }: TikTokSettingsProps) {
  const { t } = useTranslation();
  const { data: creatorInfo, isLoading, error } = useTikTokCreatorInfo(accountId);
  
  const [privacy, setPrivacy] = useState<string | undefined>(undefined);
  const [allowComments, setAllowComments] = useState(false);
  const [allowDuet, setAllowDuet] = useState(false);
  const [allowStitch, setAllowStitch] = useState(false);
  const [isBranded, setIsBranded] = useState(false);
  const [brandOrganic, setBrandOrganic] = useState(false);
  const [brandContent, setBrandContent] = useState(false);
  const [privacyWarning, setPrivacyWarning] = useState<string | null>(null);
  const [autoAddMusic, setAutoAddMusic] = useState(false);
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<'direct' | 'draft'>('direct');
  const draft = mode === 'draft';

  useEffect(() => {
    if (draft) {
      // Drafts only carry the text: the creator sets everything else in the TikTok app
      onChange({
        post_mode: 'draft',
        allow_comments: false,
        allow_duet: false,
        allow_stitch: false,
        ...(photo ? { title: title.trim() || undefined } : {}),
      });
      return;
    }
    onChange({
      post_mode: 'direct',
      privacy_level: privacy,
      allow_comments: allowComments,
      allow_duet: !photo && allowDuet,
      allow_stitch: !photo && allowStitch,
      ...(photo ? { auto_add_music: autoAddMusic, title: title.trim() || undefined } : {}),
      content_disclosure_info: isBranded ? {
        brand_organic: brandOrganic,
        brand_content: brandContent,
      } : undefined,
    });
  }, [draft, privacy, allowComments, allowDuet, allowStitch, isBranded, brandOrganic, brandContent, photo, autoAddMusic, title, onChange]);

  const brandedContentActive = isBranded && brandContent;

  const handleBrandedChange = (checked: boolean) => {
    setIsBranded(checked);
    if (!checked) {
      setBrandOrganic(false);
      setBrandContent(false);
      setPrivacyWarning(null);
    }
  };

  const handleBrandContentChange = (checked: boolean) => {
    setBrandContent(checked);
    if (checked && privacy === 'SELF_ONLY') {
      setPrivacy('PUBLIC_TO_EVERYONE');
      setPrivacyWarning(`${t(BRANDED_PRIVATE_MSG)} ${t('Privacy has been changed to “Everyone”.')}`);
    } else {
      setPrivacyWarning(null);
    }
  };

  const handlePrivacyChange = (value: string) => {
    setPrivacy(value);
    setPrivacyWarning(null);
  };

  const labelNotice = isBranded && (brandOrganic || brandContent)
    ? brandContent
      ? t("Your photo/video will be labeled as 'Paid partnership'.")
      : t("Your photo/video will be labeled as 'Promotional content'.")
    : null;

  if (isLoading) return <Skeleton className="h-64 w-full" />;

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>{t('TikTok cannot accept a post from this account right now')}</AlertTitle>
        <AlertDescription>
          {t('Please try again later. If it keeps happening, reconnect your TikTok account in Channels.')}
        </AlertDescription>
      </Alert>
    );
  }

  const isLimitReached = creatorInfo?.daily_user_posting_limit?.remaining_posts === 0;

  return (
    <Card className="border-primary/20 bg-primary/5">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-bold flex items-center justify-between">
          <span>{t('TikTok Post Settings')}</span>
          {creatorInfo && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-normal text-muted-foreground">{t('Posting as:')}</span>
              <div className="flex items-center gap-1.5 bg-background/50 px-2 py-1 rounded-full border border-primary/10">
                <Avatar className="h-5 w-5">
                  <AvatarImage src={creatorInfo.creator_avatar_url} />
                  <AvatarFallback className="text-[10px]">{creatorInfo.creator_nickname[0]}</AvatarFallback>
                </Avatar>
                <span className="text-xs font-semibold text-primary">{creatorInfo.creator_nickname}</span>
              </div>
            </div>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLimitReached && (
          <Alert variant="destructive" className="py-2">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-xs">
              {t('This TikTok account has reached its posting limit for now. Please try again later.')}
            </AlertDescription>
          </Alert>
        )}
        {!isLimitReached && creatorInfo?.daily_user_posting_limit && (
           <p className="text-[10px] text-muted-foreground text-right -mt-2">
             {t('Remaining posts today:')} <span className="font-semibold text-primary">{creatorInfo.daily_user_posting_limit.remaining_posts}</span>
           </p>
        )}

        {/* Publish directly, or send a draft to the TikTok inbox to pick a song in the app */}
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('How to post')}>
          {([
            { value: 'direct', icon: Send, label: t('Publish directly'), hint: t('PostFlow Pro posts it for you') },
            { value: 'draft', icon: Music2, label: t('Draft to pick the music'), hint: t('Finish it in the TikTok app') },
          ] as const).map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={mode === o.value}
              onClick={() => setMode(o.value)}
              className={
                mode === o.value
                  ? 'flex items-start gap-2 rounded-lg border border-primary bg-background p-2.5 text-left ring-1 ring-primary'
                  : 'flex items-start gap-2 rounded-lg border border-primary/15 bg-background/50 p-2.5 text-left hover:border-primary/40'
              }
            >
              <o.icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0">
                <span className="block text-xs font-semibold">{o.label}</span>
                <span className="block text-[10px] text-muted-foreground">{o.hint}</span>
              </span>
            </button>
          ))}
        </div>

        {draft && (
          <p className="flex gap-2 rounded bg-muted/50 p-2 text-[11px] text-muted-foreground">
            <Info className="mt-0.5 h-3 w-3 shrink-0" />
            {t('Your post goes to your TikTok inbox. Open TikTok, tap the notification, add a song from the TikTok library, choose who can see it and post. You get a reminder when it is ready.')}
          </p>
        )}

        {photo && (
          <div className="space-y-1.5">
            <Label htmlFor="tiktok_title" className="text-xs font-semibold">{t('Title (optional)')}</Label>
            <Input
              id="tiktok_title"
              value={title}
              maxLength={TIKTOK_PHOTO_TITLE_MAX}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('Shown in bold above your caption')}
            />
            <p className="text-right text-[10px] text-muted-foreground">{title.length}/{TIKTOK_PHOTO_TITLE_MAX}</p>
          </div>
        )}

        {!draft && (
          <>
        {/* Privacy Level */}
        <div className="space-y-2">
          <Label className="text-xs font-semibold">{t('Privacy Status (Mandatory)')}</Label>
          <Select onValueChange={handlePrivacyChange} value={privacy}>
            <SelectTrigger className={!privacy ? "border-destructive" : ""}>
              <SelectValue placeholder={t('Select who can see this post')} />
            </SelectTrigger>
            <SelectContent>
              {creatorInfo?.privacy_level_options.map((opt) => {
                const disabled = opt === 'SELF_ONLY' && brandedContentActive;
                return (
                  <SelectItem
                    key={opt}
                    value={opt}
                    disabled={disabled}
                    title={disabled ? t(BRANDED_PRIVATE_MSG) : undefined}
                  >
                    {PRIVACY_LABELS[opt] ? t(PRIVACY_LABELS[opt]) : opt.replace(/_/g, ' ')}
                    {disabled && <span className="ml-1 text-[10px] text-muted-foreground">— {t(BRANDED_PRIVATE_MSG)}</span>}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          {!privacy && (
            <p className="text-[10px] text-destructive">{t('Please manually select a privacy level.')}</p>
          )}
          {!DIRECT_POST_AUDITED && privacy && privacy !== 'SELF_ONLY' && (
            <p className="text-[10px] font-medium text-amber-600 dark:text-amber-400 flex items-start gap-1">
              <AlertCircle className="mt-px h-3 w-3 shrink-0" />
              {t('TikTok has not cleared PostFlow Pro for public posts yet: choose "Only me" for now, then change the visibility in the TikTok app.')}
            </p>
          )}
          {privacyWarning && (
            <p className="text-[10px] text-amber-500 font-medium flex items-center gap-1">
              <AlertCircle className="h-3 w-3" />
              {privacyWarning}
            </p>
          )}
        </div>

        {/* Interactions (TikTok guideline 2c): unchecked by default, greyed out when turned off in the creator's TikTok app */}
        <div className="space-y-2 pt-2">
          <Label className="text-xs font-semibold">{t('Allow users to')}</Label>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {[
              { id: 'comment', label: 'Comment', checked: allowComments, set: setAllowComments, off: creatorInfo?.comment_disabled },
              // Photo posts have no Duet / Stitch
              ...(photo ? [] : [
                { id: 'duet', label: 'Duet', checked: allowDuet, set: setAllowDuet, off: creatorInfo?.duet_disabled },
                { id: 'stitch', label: 'Stitch', checked: allowStitch, set: setAllowStitch, off: creatorInfo?.stitch_disabled },
              ]),
            ].map((o) => (
              <label
                key={o.id}
                className={o.off ? 'flex cursor-not-allowed items-center gap-2 text-xs opacity-50' : 'flex cursor-pointer items-center gap-2 text-xs'}
                title={o.off ? t('Turned off in your TikTok privacy settings') : undefined}
              >
                <Checkbox checked={!o.off && o.checked} disabled={!!o.off} onCheckedChange={(c) => o.set(c === true)} />
                {t(o.label)}
              </label>
            ))}
          </div>
          {(creatorInfo?.comment_disabled || (!photo && (creatorInfo?.duet_disabled || creatorInfo?.stitch_disabled))) && (
            <p className="text-[10px] text-muted-foreground">{t('Greyed-out options are turned off in your TikTok privacy settings.')}</p>
          )}
        </div>

        {/* Music (photo posts): TikTok picks a recommended track; the API cannot choose a specific song */}
        {photo && (
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-primary/10">
            <div className="space-y-0.5">
              <Label htmlFor="tiktok_music" className="text-xs">{t('Auto add music')}</Label>
              <p className="text-[10px] text-muted-foreground">
                {t('TikTok adds a recommended song to your photos. You can change it later in the TikTok app.')}
              </p>
            </div>
            <Switch id="tiktok_music" checked={autoAddMusic} onCheckedChange={setAutoAddMusic} />
          </div>
        )}

        {/* Content Disclosure */}
        <div className="space-y-3 pt-2 border-t border-primary/10">
          <div
            className="flex items-center justify-between"
            title={t('You need to indicate if your content promotes yourself, a third party, or both.')}
          >
            <div className="space-y-0.5">
              <Label className="text-xs flex items-center gap-1">
                {photo ? t('Disclose post content') : t('Disclose video content')}
                <Info className="h-3 w-3 text-muted-foreground" aria-label={t('You need to indicate if your content promotes yourself, a third party, or both.')} />
              </Label>
              <p className="text-[10px] text-muted-foreground">
                {photo
                  ? t('Turn on to disclose that this post promotes goods or services in exchange for something of value. You need to indicate if your content promotes yourself, a third party, or both.')
                  : t('Turn on to disclose that this video promotes goods or services in exchange for something of value. You need to indicate if your content promotes yourself, a third party, or both.')}
              </p>
            </div>
            <Switch
              checked={isBranded}
              onCheckedChange={handleBrandedChange}
            />
          </div>

          {isBranded && (
            <div className="space-y-3 bg-background/30 p-3 rounded-lg border border-primary/5">
              <div className="flex items-start space-x-2">
                <Checkbox 
                  id="brand_organic" 
                  checked={brandOrganic} 
                  onCheckedChange={(checked) => setBrandOrganic(checked === true)}
                />
                <div className="grid gap-1.5 leading-none">
                  <label
                    htmlFor="brand_organic"
                    className="text-[11px] font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                  >
                    {t('Your brand (Organic)')}
                  </label>
                  <p className="text-[10px] text-muted-foreground">
                    {t('You are promoting your own brand or service.')}
                  </p>
                </div>
              </div>
              <div className="flex items-start space-x-2">
                <Checkbox 
                  id="brand_content" 
                  checked={brandContent} 
                  onCheckedChange={(checked) => handleBrandContentChange(checked === true)}
                />
                <div className="grid gap-1.5 leading-none">
                  <label
                    htmlFor="brand_content"
                    className="text-[11px] font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                  >
                    {t('Branded content')}
                  </label>
                  <p className="text-[10px] text-muted-foreground">
                    {t('You are promoting a third-party brand or service.')}
                  </p>
                </div>
              </div>
              {!brandOrganic && !brandContent && (
                <p className="text-[10px] text-destructive font-medium">
                  {t('You need to indicate if your content promotes yourself, a third party, or both.')}
                </p>
              )}
              {labelNotice && (
                <p className="text-[10px] text-primary font-medium">{labelNotice}</p>
              )}
            </div>
          )}
        </div>

          </>
        )}

        {/* User awareness (guideline 5d) */}
        {!draft && <p className="flex gap-2 rounded bg-muted/50 p-2 text-[10px] text-muted-foreground">
          <Info className="mt-0.5 h-3 w-3 shrink-0" />
          {photo
            ? t('After publishing, it may take a few minutes for your photos to process and appear on your TikTok profile.')
            : t('After publishing, it may take a few minutes for your video to process and appear on your TikTok profile.')}
        </p>}
      </CardContent>
    </Card>
  );
}


/** Compliance declaration shown right before the publish button (TikTok guidelines 2 & 4). */
export function TikTokConsent({ meta }: { meta?: TikTokMetadata }) {
  const { t } = useTranslation();
  const branded = !!meta?.content_disclosure_info?.brand_content;
  const link = (href: string, label: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
      {label}
    </a>
  );
  return (
    <p className="text-xs text-muted-foreground">
      {t("By posting, you agree to TikTok's")}{' '}
      {branded && (
        <>
          {link('https://www.tiktok.com/legal/page/global/bc-policy/en', t('Branded Content Policy'))} {t('and')}{' '}
        </>
      )}
      {link('https://www.tiktok.com/legal/page/global/music-usage-confirmation/en', t('Music Usage Confirmation'))}.
    </p>
  );
}
