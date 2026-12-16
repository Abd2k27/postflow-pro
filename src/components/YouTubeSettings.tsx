import { useTranslation } from 'react-i18next';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Info, Youtube } from 'lucide-react';
import { useAccounts } from '@/hooks/useAccounts';

/** Set VITE_YOUTUBE_AUDITED=true once Google approves the YouTube API audit (public uploads allowed). */
const YOUTUBE_AUDITED = import.meta.env.VITE_YOUTUBE_AUDITED === 'true';

interface YouTubeSettingsProps {
  defaultTitle: string;
  onChange: (settings: YouTubeMetadata) => void;
  /** The channel these settings are for (several can be connected). */
  accountId?: string;
}

export interface YouTubeMetadata {
  title: string;
  privacy: 'public' | 'private' | 'unlisted';
  madeForKids: boolean;
}

export function YouTubeSettings({ defaultTitle, onChange, accountId }: YouTubeSettingsProps) {
  const { t } = useTranslation();
  const { data: accounts } = useAccounts();
  const ytAccount = accounts?.find((a) => (accountId ? a.id === accountId : a.platform === 'youtube'));

  // First line of the caption, without characters YouTube rejects
  const [title, setTitle] = useState(defaultTitle.split('\n')[0].replace(/[<>]/g, '').substring(0, 100));
  const [privacy, setPrivacy] = useState<'public' | 'private' | 'unlisted'>(YOUTUBE_AUDITED ? 'public' : 'private');
  const [madeForKids, setMadeForKids] = useState(false);

  useEffect(() => {
    onChange({ title, privacy, madeForKids });
  }, [title, privacy, madeForKids, onChange]);

  return (
    <Card className="border-red-500/20 bg-red-500/5">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Youtube className="h-4 w-4 text-red-600 dark:text-red-400" />
            <span>{t('YouTube Video Settings')}</span>
          </div>
          {ytAccount?.username && (
            <span className="text-xs font-normal text-muted-foreground">
              {t('Channel:')} <span className="font-semibold text-red-600 dark:text-red-400">{ytAccount.username}</span>
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label className="text-xs font-semibold">{t('Video Title (Required)')}</Label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value.replace(/[<>]/g, ''))}
            placeholder={t('Enter video title')}
            maxLength={100}
          />
          <p className="text-[10px] text-muted-foreground text-right">{title.length}/100</p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label className="text-xs font-semibold">{t('Visibility')}</Label>
            <Select value={privacy} onValueChange={(v: any) => setPrivacy(v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="public">{t('Public')}</SelectItem>
                <SelectItem value="private">{t('Private')}</SelectItem>
                <SelectItem value="unlisted">{t('Unlisted')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between pt-6">
            <div className="space-y-0.5">
              <Label className="text-xs">{t('Made for Kids?')}</Label>
              <p className="text-[10px] text-muted-foreground">{t('Required by YouTube')}</p>
            </div>
            <Switch checked={madeForKids} onCheckedChange={setMadeForKids} />
          </div>
        </div>

        {!YOUTUBE_AUDITED && (
          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {t('Until Google approves PostFlow Pro, YouTube keeps videos uploaded through the app private. You can make them public in YouTube Studio.')}
          </p>
        )}
        <p className="text-[11px] text-muted-foreground">
          {t('Vertical videos of 3 minutes or less are published as Shorts.')}
        </p>
      </CardContent>
    </Card>
  );
}
