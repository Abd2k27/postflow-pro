import { useTranslation } from 'react-i18next';
import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertCircle, Facebook, Instagram } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useWorkspaceId } from '@/contexts/WorkspaceContext';

interface MetaSettingsProps {
  platform: 'facebook' | 'instagram';
  onChange: (settings: MetaMetadata) => void;
  /** The connected Meta account to list Pages from (several can be connected). */
  accountId?: string;
  /** Shown in the title when several accounts of this network are selected. */
  accountLabel?: string;
}

export interface MetaMetadata {
  /** Facebook Page to publish to */
  page_id?: string;
  /** Instagram professional account to publish to */
  ig_account_id?: string;
  /** Instagram: regular post (feed / Reel / carousel) or Story. */
  ig_format?: 'feed' | 'story';
}

interface MetaPage {
  id: string;
  name: string;
  picture?: string;
  instagram?: { id: string; username?: string };
}

function useMetaPages(platform: 'facebook' | 'instagram', accountId?: string) {
  const wsId = useWorkspaceId();
  return useQuery({
    queryKey: ['meta-pages', platform, wsId, accountId ?? null],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('get-meta-pages', {
        body: { platform, workspace_id: wsId, account_id: accountId },
      });
      if (error) throw error;
      return { pages: (data?.pages ?? []) as MetaPage[], channel: Boolean(data?.channel) };
    },
    staleTime: 1000 * 60,
  });
}

export function MetaSettings({ platform, onChange, accountId, accountLabel }: MetaSettingsProps) {
  const { data, isLoading, error } = useMetaPages(platform, accountId);
  const pages = data?.pages;
  // A Page / Instagram channel publishes to itself: no destination to pick.
  const isChannel = Boolean(data?.channel);
  const isFacebook = platform === 'facebook';
  const { t } = useTranslation();

  // Facebook: any granted Page. Instagram: Pages that have a linked professional account.
  const options = (pages ?? [])
    .filter((p) => isFacebook || p.instagram)
    .map((p) => ({
      value: isFacebook ? p.id : p.instagram!.id,
      label: isFacebook ? p.name : `@${p.instagram!.username ?? p.instagram!.id} (${p.name})`,
    }));

  const [selected, setSelected] = useState<string | undefined>(undefined);
  const [format, setFormat] = useState<'feed' | 'story'>('feed');

  // Pre-select when there is exactly one destination
  useEffect(() => {
    if (!selected && options.length === 1) setSelected(options[0].value);
  }, [options, selected]);

  useEffect(() => {
    onChange(isFacebook ? { page_id: selected } : { ig_account_id: selected, ig_format: format });
  }, [selected, isFacebook, onChange, format]);

  const Icon = isFacebook ? Facebook : Instagram;
  const color = isFacebook ? 'text-blue-600 dark:text-blue-400' : 'text-pink-600 dark:text-pink-400';
  const borderColor = isFacebook ? 'border-blue-500/20' : 'border-pink-500/20';
  const bgColor = isFacebook ? 'bg-blue-500/5' : 'bg-pink-500/5';

  return (
    <Card className={`${borderColor} ${bgColor}`}>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-bold flex items-center gap-2">
          <Icon className={`h-4 w-4 ${color}`} />
          <span>{isFacebook ? t('Facebook Settings') : t('Instagram Settings')}</span>
          {accountLabel && <span className="font-normal text-muted-foreground">· {accountLabel}</span>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading && <Skeleton className="h-10 w-full" />}

        {error && (
          <Alert variant="destructive" className="py-2">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-xs">
              {isFacebook ? t('Could not load your Facebook Pages. Please reconnect your account.') : t('Could not load your Instagram accounts. Please reconnect your account.')}
            </AlertDescription>
          </Alert>
        )}

        {!isLoading && !error && options.length === 0 && (
          <Alert variant="destructive" className="py-2">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-xs">
              {isFacebook
                ? t('No Facebook Page found. Reconnect Facebook and select at least one Page.')
                : t('No Instagram professional account found. Link an Instagram Business or Creator account to one of your Facebook Pages, then reconnect.')}
            </AlertDescription>
          </Alert>
        )}

        {options.length > 0 && !isChannel && (
          <div className="space-y-2">
            <Label className="text-xs font-semibold">
              {isFacebook ? t('Publish to Page') : t('Publish to Instagram account')}
            </Label>
            <Select value={selected} onValueChange={setSelected}>
              <SelectTrigger className={!selected ? 'border-destructive' : ''}>
                <SelectValue placeholder={isFacebook ? t('Select a Page') : t('Select an account')} />
              </SelectTrigger>
              <SelectContent>
                {options.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[10px] text-muted-foreground">
              {isFacebook
                ? t('Posts are published publicly on the selected Page, with your image or video attached.')
                : t('Images must be JPEG. Videos are published as Reels.')}
            </p>
          </div>
        )}

        {options.length > 0 && isChannel && (
          <p className="text-[11px] text-muted-foreground">
            {isFacebook
              ? t('Posts are published publicly on this Page, with your image or video attached.')
              : t('Images must be JPEG. Videos are published as Reels.')}
          </p>
        )}

        {!isFacebook && options.length > 0 && (
          <div className="space-y-2">
            <Label className="text-xs font-semibold">{t('Format')}</Label>
            <div className="flex gap-1.5">
              {([
                ['feed', 'Post / Reel'],
                ['story', 'Story'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFormat(id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${format === id ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
                >
                  {t(label)}
                </button>
              ))}
            </div>
            {format === 'story' && (
              <p className="text-[10px] text-muted-foreground">{t('Stories show one image or video for 24 hours. The caption is not shown on a Story.')}</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
