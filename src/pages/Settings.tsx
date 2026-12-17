import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  CreditCard,
  FileText,
  KeyRound,
  Link2,
  Loader2,
  Menu,
  Plus,
  Scale,
  SlidersHorizontal,
  Tag as TagIcon,
  Copy,
  LogOut,
  Trash2,
  User,
  UserMinus,
  UserPlus,
  Users,
  Hash,
  Contact,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { TagChip } from '@/components/TagPicker';
import { PostingScheduleEditor } from '@/components/composer/PostingScheduleEditor';
import { useProfile, useUpdateProfile, useDeleteAccount } from '@/hooks/useProfile';
import { useStats } from '@/hooks/useStats';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentWorkspace, type WorkspaceRole } from '@/contexts/WorkspaceContext';
import { inviteUrl, useChangeRole, useCreateInvite, useInvites, useRemoveMember, useRevokeInvite, useWorkspaceMembers, type MemberRole } from '@/hooks/useTeam';
import { format } from '@/lib/dates';
import { useAccounts } from '@/hooks/useAccounts';
import { usePostingSchedule, DEFAULT_SCHEDULE } from '@/hooks/usePostingSchedule';
import {
  TAG_COLORS,
  useDeleteSnippet,
  useDeleteTag,
  usePreferences,
  useSavePreferences,
  useSaveSnippet,
  useSaveTag,
  useSnippets,
  useTags,
  type Preferences,
  type Snippet,
  type Tag,
  type TagColor,
} from '@/hooks/useWorkspace';
import { supabase } from '@/lib/supabase';
import { BioSection, HashtagsSection, LinksSection } from '@/pages/settings/ContentToolsSections';
import { cn } from '@/lib/utils';
import { LANGUAGES, setLanguage, type Language } from '@/i18n';
import { PLATFORM_CONFIG } from '@/types/post';
import { AccentPicker, BackgroundPicker, ThemeModePicker } from '@/components/ThemePicker';
import { useApplyAppTheme } from '@/hooks/useAppTheme';
import { planName } from '@/lib/plans';

const SECTIONS = [
  {
    group: 'Account',
    items: [
      { id: 'profile', label: 'Profile', icon: User },
      { id: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
      { id: 'notifications', label: 'Notifications', icon: Bell },
    ],
  },
  {
    group: 'Workspace',
    items: [
      { id: 'team', label: 'Team', icon: Users },
      { id: 'channels', label: 'Channels', icon: Link2 },
      { id: 'plan', label: 'Plans & usage', icon: CreditCard },
    ],
  },
  {
    group: 'Features',
    items: [
      { id: 'tags', label: 'Tags', icon: TagIcon },
      { id: 'snippets', label: 'Snippets', icon: FileText },
      { id: 'hashtags', label: 'Hashtags', icon: Hash },
      { id: 'links', label: 'Short links', icon: Link2 },
      { id: 'bio', label: 'Link in bio', icon: Contact },
    ],
  },
  {
    group: 'Other',
    items: [{ id: 'legal', label: 'Legal & privacy', icon: Scale }],
  },
] as const;
type SectionId = (typeof SECTIONS)[number]['items'][number]['id'];
type SectionItem = { id: SectionId; label: string; icon: typeof User };
const ALL_ITEMS: SectionItem[] = SECTIONS.flatMap((g) => [...g.items] as SectionItem[]);
const ALL_IDS = ALL_ITEMS.map((i) => i.id);

/* ---------- Building blocks ---------- */

function Block({ title, description, children, action }: { title: string; description?: string; children?: React.ReactNode; action?: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <section className="rounded-3xl border border-border/80 bg-card p-4 shadow-soft sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{t(title)}</h2>
          {description && <p className="mt-1 max-w-xl text-sm text-muted-foreground">{t(description)}</p>}
        </div>
        {action}
      </div>
      {children && <div className="mt-5">{children}</div>}
    </section>
  );
}

function Row({ title, description, children, stacked }: { title: string; description?: string; children: React.ReactNode; stacked?: boolean }) {
  const { t } = useTranslation();
  return (
    <div
      className={cn(
        'flex flex-col gap-3 border-b border-border/70 py-5 first:pt-0 last:border-0 last:pb-0',
        !stacked && 'sm:flex-row sm:items-center sm:justify-between'
      )}
    >
      <div className="max-w-md">
        <p className="text-sm font-semibold">{t(title)}</p>
        {description && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t(description)}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Soon() {
  const { t } = useTranslation();
  return <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground">{t('Coming soon')}</span>;
}

/* ---------- Sections ---------- */

function ProfileSection() {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const updateProfile = useUpdateProfile();
  const deleteAccount = useDeleteAccount();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const { t } = useTranslation();

  useEffect(() => {
    if (profile) setName(profile.displayName);
  }, [profile]);

  const initials = (profile?.displayName || profile?.email || '?').trim()[0]?.toUpperCase();

  const saveName = async () => {
    try {
      await updateProfile.mutateAsync({ displayName: name.trim() });
      toast.success(t('Name updated'));
    } catch {
      toast.error(t('Could not save your name'));
    }
  };

  const savePassword = async () => {
    if (password.length < 8) return toast.error(t('Use at least 8 characters'));
    if (password !== confirm) return toast.error(t('The two passwords do not match'));
    setSavingPassword(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSavingPassword(false);
    if (error) return toast.error(error.message);
    setPassword('');
    setConfirm('');
    toast.success(t('Password updated'));
  };

  const onDelete = async () => {
    try {
      await deleteAccount.mutateAsync();
      toast.success(t('Account deleted'));
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(t('Could not delete account: {{error}}', { error: err instanceof Error ? err.message : t('unknown error') }));
    }
  };

  return (
    <>
      <Block title="Profile">
        <div className="flex items-center gap-4">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-pastel-lilac text-2xl font-bold">{initials}</span>
          <div className="text-sm">
            <p className="font-semibold">{profile?.displayName || t('Your name')}</p>
            <p className="text-muted-foreground">{profile?.email}</p>
          </div>
        </div>
        <div className="mt-6 space-y-5">
          <div>
            <p className="mb-1.5 text-sm font-semibold">{t('Name')}</p>
            <div className="flex gap-2">
              <Input value={name} onChange={(e) => setName(e.target.value)} />
              <Button variant="outline" onClick={saveName} disabled={updateProfile.isPending || name.trim() === (profile?.displayName ?? '')}>
                {t('Save changes')}
              </Button>
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-sm font-semibold">{t('Email')}</p>
            <Input value={profile?.email ?? ''} disabled />
            <p className="mt-1.5 text-xs text-muted-foreground">{t('This is the email you sign in with.')}</p>
          </div>
        </div>
      </Block>

      <Block title="Password" description="Choose a new password for signing in to PostFlow Pro.">
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <Input type="password" autoComplete="new-password" placeholder={t('New password')} value={password} onChange={(e) => setPassword(e.target.value)} />
          <Input type="password" autoComplete="new-password" placeholder={t('Confirm password')} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <Button variant="outline" onClick={savePassword} disabled={savingPassword || !password}>
            {savingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} {t('Update')}
          </Button>
        </div>
      </Block>

      <Block
        title="Delete your account and data"
        description="When you delete your account you lose access to PostFlow Pro, and we permanently delete your posts, media library and connected channels."
      >
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" className="border-destructive/60 text-destructive hover:bg-destructive hover:text-destructive-foreground">
              <Trash2 className="h-4 w-4" /> {t('Delete account and data')}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('Delete your account?')}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('This permanently deletes your PostFlow Pro account, including scheduled posts, media library and connected channels. This cannot be undone.')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('Cancel')}</AlertDialogCancel>
              <AlertDialogAction
                onClick={onDelete}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                disabled={deleteAccount.isPending}
              >
                {deleteAccount.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                {t('Yes, delete my account')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Block>
    </>
  );
}

function PrefSelect<K extends keyof Preferences>({
  field,
  options,
}: {
  field: K;
  options: { value: Preferences[K]; label: string }[];
}) {
  const { prefs } = usePreferences();
  const save = useSavePreferences();
  const { t } = useTranslation();
  return (
    <Select
      value={String(prefs[field])}
      onValueChange={async (v) => {
        const opt = options.find((o) => String(o.value) === v)!;
        try {
          await save.mutateAsync({ [field]: opt.value } as Partial<Preferences>);
          toast.success(t('Preference saved'));
        } catch {
          toast.error(t('Could not save the preference'));
        }
      }}
    >
      <SelectTrigger className="h-10 w-52 rounded-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={String(o.value)} value={String(o.value)}>
            {t(o.label)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function LanguageSelect() {
  const { i18n } = useTranslation();
  const save = useSavePreferences();
  const { t } = useTranslation();
  const current = (i18n.resolvedLanguage ?? 'en') as Language;
  return (
    <Select
      value={current}
      onValueChange={async (v) => {
        const lang = v as Language;
        await setLanguage(lang);
        try {
          await save.mutateAsync({ language: lang });
          toast.success(t('Preference saved'));
        } catch {
          toast.error(t('Could not save the preference'));
        }
      }}
    >
      <SelectTrigger className="h-10 w-52 rounded-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {LANGUAGES.map((l) => (
          <SelectItem key={l.id} value={l.id}>
            {l.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function PreferencesSection() {
  const { data: schedule } = usePostingSchedule();
  const s = schedule ?? DEFAULT_SCHEDULE;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const { t } = useTranslation();
  return (
    <Block title="Preferences">
      <Row stacked title="Appearance" description="Light, dark, or follow your device's setting.">
        <ThemeModePicker />
      </Row>
      <Row title="Background" description="A neutral background, a color of your choice, or a gradient." stacked>
        <BackgroundPicker />
      </Row>
      <Row title="Accent color" description="The color of buttons, links and highlights. Pick the last swatch for any color." stacked>
        <AccentPicker />
      </Row>
      <Row title="Language" description="The language of the PostFlow Pro interface.">
        <LanguageSelect />
      </Row>
      <Row title="Timezone" description="Posting slots and the calendar use your device's timezone.">
        <span className="rounded-full bg-muted px-4 py-2 text-sm font-medium">{timezone.replace(/_/g, ' ')}</span>
      </Row>
      <Row title="Time format" description="How times show in the queue and the calendar.">
        <PrefSelect field="timeFormat" options={[{ value: '24h', label: '24-hour (17:00)' }, { value: '12h', label: '12-hour (5:00 PM)' }]} />
      </Row>
      <Row title="Start of week" description="First day of the week in the calendar.">
        <PrefSelect field="weekStartsOn" options={[{ value: 1, label: 'Monday' }, { value: 0, label: 'Sunday' }]} />
      </Row>
      <Row title="Landing page" description="Where you land after signing in.">
        <PrefSelect
          field="landingPage"
          options={[
            { value: '/dashboard', label: 'Home' },
            { value: '/history', label: 'Publish' },
            { value: '/create', label: 'Create' },
          ]}
        />
      </Row>
      <Row title="Default posting action" description="What the main button of the composer does when no time is picked.">
        <PrefSelect
          field="defaultPostingAction"
          options={[
            { value: 'queue', label: 'Add to queue' },
            { value: 'now', label: 'Publish now' },
            { value: 'custom', label: 'Set date and time' },
          ]}
        />
      </Row>
      <Row title="Posting times" description={t('Queue slots: {{times}}', { times: s.times.join(', ') }) + ' · ' + (s.days.length === 7 ? t('every day') : t('{{count}} days a week', { count: s.days.length }))}>
        <PostingScheduleEditor />
      </Row>
    </Block>
  );
}

function NotificationsSection() {
  const { data: profile } = useProfile();
  const updateProfile = useUpdateProfile();
  const { t } = useTranslation();
  const set = async (patch: { notifyPublish?: boolean; notifyFailure?: boolean }) => {
    try {
      await updateProfile.mutateAsync(patch);
      toast.success(t('Notification preference saved'));
    } catch {
      toast.error(t('Could not save'));
    }
  };
  return (
    <Block
      title="Notifications"
      description="Choose the emails you want to receive. Email delivery is being rolled out: your choices are saved and apply as soon as it is live."
      action={<Soon />}
    >
      <div className="mb-2 flex justify-end pr-1 text-xs font-semibold text-muted-foreground">{t('Email')}</div>
      <Row title="Post failures" description="When a scheduled post fails to publish.">
        <Switch checked={profile?.notifyFailure ?? true} onCheckedChange={(v) => set({ notifyFailure: v })} />
      </Row>
      <Row title="Published post confirmations" description="When a post is published.">
        <Switch checked={profile?.notifyPublish ?? true} onCheckedChange={(v) => set({ notifyPublish: v })} />
      </Row>
    </Block>
  );
}

function ChannelsSection() {
  const navigate = useNavigate();
  const { data: accounts, isLoading } = useAccounts();
  const connected = (accounts ?? []).filter((a) => a.connected);
  const { t } = useTranslation();
  const { can } = useCurrentWorkspace();
  return (
    <Block
      title="Channels"
      description="The Facebook Pages, Instagram and TikTok accounts PostFlow Pro can publish to."
      action={
        can.manageChannels ? (
          <Button size="sm" onClick={() => navigate('/accounts')}>
            <Plus className="h-4 w-4" /> {t('Connect channel')}
          </Button>
        ) : undefined
      }
    >
      {isLoading ? (
        <Skeleton className="h-16 rounded-2xl" />
      ) : connected.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{t('No channel connected yet.')}</p>
      ) : (
        <div className="divide-y divide-border/70 rounded-2xl border border-border/80">
          {connected.map((a) => {
            const Icon = PlatformIcons[a.platform];
            return (
              <div key={a.id} className="flex items-center gap-3 p-3">
                <span className={cn('flex h-9 w-9 items-center justify-center rounded-full', PLATFORM_TILE[a.platform])}>
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{a.username || PLATFORM_CONFIG[a.platform].label}</p>
                  <p className="text-xs text-muted-foreground">{PLATFORM_CONFIG[a.platform].label}</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/accounts')}>
                  {t('Manage')}
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </Block>
  );
}

function PlanSection() {
  const { data: profile } = useProfile();
  const { data: stats } = useStats();
  const used = stats?.totalPosts ?? 0;
  const limit = profile?.postLimit || 10;
  const { t } = useTranslation();
  return (
    <Block title="Plans & usage" description={t('You are on the {{plan}} plan during early access.', { plan: planName(profile?.plan) })}>
      <div className="flex justify-between text-sm">
        <span className="font-medium">{t('Posts')}</span>
        <span className="text-muted-foreground">
          {used} / {limit}
        </span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} />
      </div>
      <div className="mt-5 rounded-2xl bg-pastel-lilac/60 p-4 text-sm">
        <p className="font-semibold">{t('Pro is coming soon')}</p>
        <p className="mt-1 text-sm text-muted-foreground sm:text-base">{t('More posts and channels, AI Assistant and post insights. Early users get the best deal.')}</p>
      </div>
    </Block>
  );
}

function TagDialog({ tag, open, onOpenChange }: { tag?: Tag; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [name, setName] = useState(tag?.name ?? '');
  const [color, setColor] = useState<TagColor>(tag?.color ?? 'sky');
  const save = useSaveTag();
  const { t } = useTranslation();
  const submit = async () => {
    try {
      await save.mutateAsync({ id: tag?.id, name, color });
      toast.success(tag ? t('Tag updated') : t('Tag created'));
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Could not save the tag'));
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-3xl">
        <DialogTitle>{tag ? t('Edit tag') : t('New tag')}</DialogTitle>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. Product launch')} autoFocus onKeyDown={(e) => e.key === 'Enter' && submit()} />
        <div className="flex gap-2">
          {(Object.keys(TAG_COLORS) as TagColor[]).map((c) => (
            <button
              key={c}
              onClick={() => setColor(c)}
              aria-label={c}
              className={cn('h-8 w-8 rounded-full', TAG_COLORS[c], color === c && 'ring-2 ring-foreground ring-offset-2 ring-offset-background')}
            />
          ))}
        </div>
        <div className="flex items-center justify-between">
          <TagChip tag={{ id: 'preview', name: name || t('Preview'), color }} />
          <Button onClick={submit} disabled={save.isPending}>
            {t('Save tag')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TagsSection() {
  const { data: tags, isLoading } = useTags();
  const deleteTag = useDeleteTag();
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<{ key: number; tag?: Tag } | null>(null);
  return (
    <Block
      title="Tags"
      description="Organize posts and ideas by campaign, topic or client, then filter Publish and Create by tag."
      action={
        <Button size="sm" onClick={() => setDialog({ key: Date.now() })}>
          <Plus className="h-4 w-4" /> {t('New tag')}
        </Button>
      }
    >
      {isLoading ? (
        <Skeleton className="h-16 rounded-2xl" />
      ) : !tags?.length ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-10 text-center">
          <TagIcon className="h-7 w-7 text-muted-foreground" />
          <p className="font-semibold">{t('No tags yet')}</p>
          <p className="max-w-sm text-sm text-muted-foreground">{t('Create tags here, or right from the composer and the idea editor.')}</p>
        </div>
      ) : (
        <div className="divide-y divide-border/70 rounded-2xl border border-border/80">
          {tags.map((tg) => (
            <div key={tg.id} className="flex items-center justify-between gap-3 p-3">
              <TagChip tag={tg} className="text-xs" />
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" onClick={() => setDialog({ key: Date.now(), tag: tg })}>
                  {t('Edit')}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 hover:text-destructive"
                  onClick={async () => {
                    await deleteTag.mutateAsync(tg.id);
                    toast.success(t('Tag deleted'));
                  }}
                  aria-label={`${t('Delete')} ${tg.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      {dialog && <TagDialog key={dialog.key} tag={dialog.tag} open onOpenChange={(o) => !o && setDialog(null)} />}
    </Block>
  );
}

function SnippetDialog({ snippet, open, onOpenChange }: { snippet?: Snippet; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [name, setName] = useState(snippet?.name ?? '');
  const [body, setBody] = useState(snippet?.body ?? '');
  const save = useSaveSnippet();
  const { t } = useTranslation();
  const submit = async () => {
    try {
      await save.mutateAsync({ id: snippet?.id, name, body });
      toast.success(snippet ? t('Snippet updated') : t('Snippet created'));
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Could not save the snippet'));
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-3xl">
        <DialogTitle>{snippet ? t('Edit snippet') : t('New snippet')}</DialogTitle>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Name, e.g. Shop link')} autoFocus />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={t('Text to insert in your posts: a signature, a link, a disclaimer…')}
          className="min-h-[140px] w-full resize-none rounded-xl border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
        />
        <div className="flex justify-end">
          <Button onClick={submit} disabled={save.isPending}>
            {t('Save snippet')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SnippetsSection() {
  const { data: snippets, isLoading } = useSnippets();
  const del = useDeleteSnippet();
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<{ key: number; snippet?: Snippet } | null>(null);
  return (
    <Block
      title="Snippets"
      description="Reusable bits of text you can drop into any post from the composer."
      action={
        <Button size="sm" onClick={() => setDialog({ key: Date.now() })}>
          <Plus className="h-4 w-4" /> {t('New snippet')}
        </Button>
      }
    >
      {isLoading ? (
        <Skeleton className="h-16 rounded-2xl" />
      ) : !snippets?.length ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-10 text-center">
          <FileText className="h-7 w-7 text-muted-foreground" />
          <p className="font-semibold">{t('No snippets yet')}</p>
          <p className="max-w-sm text-sm text-muted-foreground">{t('Save your shop link, a signature or a hashtag set once and reuse it in a click.')}</p>
        </div>
      ) : (
        <div className="divide-y divide-border/70 rounded-2xl border border-border/80">
          {snippets.map((sn) => (
            <div key={sn.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{sn.name}</p>
                <p className="truncate text-xs text-muted-foreground">{sn.body}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setDialog({ key: Date.now(), snippet: sn })}>
                {t('Edit')}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 hover:text-destructive"
                onClick={async () => {
                  await del.mutateAsync(sn.id);
                  toast.success(t('Snippet deleted'));
                }}
                aria-label={`${t('Delete')} ${sn.name}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
      {dialog && <SnippetDialog key={dialog.key} snippet={dialog.snippet} open onOpenChange={(o) => !o && setDialog(null)} />}
    </Block>
  );
}

const MEMBER_ROLES: MemberRole[] = ['admin', 'editor', 'contributor'];
const ROLE_LABELS: Record<WorkspaceRole, string> = { owner: 'Owner', admin: 'Admin', editor: 'Editor', contributor: 'Contributor' };

function RoleGuide() {
  const { t } = useTranslation();
  const rows: [string, string][] = [
    ['Admin', 'Everything, including channels and the team.'],
    ['Editor', 'Writes, schedules, publishes and approves posts.'],
    ['Contributor', 'Writes posts and submits them for approval.'],
  ];
  return (
    <div className="mb-4 grid gap-2 sm:grid-cols-3">
      {rows.map(([role, text]) => (
        <div key={role} className="rounded-xl bg-muted/60 px-3 py-2">
          <p className="text-xs font-semibold">{t(role)}</p>
          <p className="text-xs text-muted-foreground">{t(text)}</p>
        </div>
      ))}
    </div>
  );
}

function TeamSection() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { workspaceId, current, switchWorkspace, can } = useCurrentWorkspace();
  const isOwner = workspaceId === user?.id;
  const manage = can.manageTeam;
  const { data: members, isLoading } = useWorkspaceMembers(workspaceId);
  const { data: invites } = useInvites(manage);
  const createInvite = useCreateInvite();
  const changeRole = useChangeRole();
  const [inviteRole, setInviteRole] = useState<MemberRole>('editor');
  const revokeInvite = useRevokeInvite();
  const removeMember = useRemoveMember();
  const [newLink, setNewLink] = useState<string | null>(null);

  const copy = async (url: string) => {
    await navigator.clipboard.writeText(url);
    toast.success(t('Link copied'));
  };
  const onCreate = async () => {
    try {
      const token = await createInvite.mutateAsync(inviteRole);
      setNewLink(inviteUrl(token));
    } catch {
      toast.error(t('Could not create the invite link'));
    }
  };

  return (
    <>
      <Block
        title={isOwner ? 'Your team' : t('{{name}}’s team', { name: current?.name ?? '' })}
        description={
          isOwner
            ? 'Invite people to work in your workspace. Each role decides what they can do.'
            : 'You are a member of this workspace. You share its channels, posts, ideas and media.'
        }
        action={
          manage ? (
            <div className="flex items-center gap-2">
              <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as MemberRole)}>
                <SelectTrigger className="h-9 w-36 rounded-full" aria-label={t('Role')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MEMBER_ROLES.map((r) => (
                    <SelectItem key={r} value={r}>{t(ROLE_LABELS[r])}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button size="sm" onClick={onCreate} disabled={createInvite.isPending}>
                {createInvite.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />} {t('Invite someone')}
              </Button>
            </div>
          ) : undefined
        }
      >
        <RoleGuide />
        {newLink && (
          <div className="mb-5 rounded-2xl bg-pastel-mint/60 p-4">
            <p className="text-sm font-semibold">{t('Send this link to the person you want to invite')}</p>
            <div className="mt-2 flex gap-2">
              <Input readOnly value={newLink} onFocus={(e) => e.target.select()} className="bg-card" />
              <Button variant="outline" onClick={() => copy(newLink)}>
                <Copy className="h-4 w-4" /> {t('Copy')}
              </Button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {t('Single-use link, valid for 7 days.')} {t('Role: {{role}}', { role: t(ROLE_LABELS[inviteRole]) })}
            </p>
          </div>
        )}
        {isLoading ? (
          <Skeleton className="h-16 rounded-2xl" />
        ) : (
          <div className="divide-y divide-border/70 rounded-2xl border border-border/80">
            {(members ?? []).map((m) => (
              <div key={m.userId} className="flex items-center gap-3 p-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-pastel-lilac text-sm font-semibold">
                  {(m.name || m.email || '?').trim()[0]?.toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {m.name || m.email}
                    {m.userId === user?.id && <span className="font-normal text-muted-foreground"> · {t('you')}</span>}
                  </p>
                  {m.name && <p className="truncate text-xs text-muted-foreground">{m.email}</p>}
                </div>
                {manage && m.role !== 'owner' && m.userId !== user?.id ? (
                  <Select
                    value={m.role}
                    onValueChange={async (v) => {
                      try {
                        await changeRole.mutateAsync({ ownerId: workspaceId!, memberId: m.userId, role: v as MemberRole });
                        toast.success(t('Role updated'));
                      } catch {
                        toast.error(t('Could not change the role'));
                      }
                    }}
                  >
                    <SelectTrigger className="h-8 w-32 rounded-full text-xs" aria-label={t('Role')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MEMBER_ROLES.map((r) => (
                        <SelectItem key={r} value={r}>{t(ROLE_LABELS[r])}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
                    {t(ROLE_LABELS[m.role])}
                  </span>
                )}
                {manage && m.role !== 'owner' && m.userId !== user?.id && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-9 w-9 hover:text-destructive" aria-label={t('Remove from team')}>
                        <UserMinus className="h-4 w-4" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t('Remove {{name}} from your team?', { name: m.name || m.email })}</AlertDialogTitle>
                        <AlertDialogDescription>
                          {t('They immediately lose access to your channels, posts and media. Posts they created stay in your workspace.')}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{t('Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          onClick={async () => {
                            await removeMember.mutateAsync({ ownerId: workspaceId!, memberId: m.userId });
                            toast.success(t('Member removed'));
                          }}
                        >
                          {t('Remove')}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
            ))}
          </div>
        )}
        {manage && members?.length === 1 && !newLink && (
          <p className="mt-3 text-sm text-muted-foreground">{t('No one else yet. Invite a teammate, a client or a freelancer.')}</p>
        )}
      </Block>

      {manage && !!invites?.length && (
        <Block title="Pending invite links" description="Links that have not been used yet. Revoke one if it was sent to the wrong person.">
          <div className="divide-y divide-border/70 rounded-2xl border border-border/80">
            {invites.map((i) => (
              <div key={i.token} className="flex items-center gap-3 p-3">
                <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                <p className="min-w-0 flex-1 truncate text-sm">
                  {t(ROLE_LABELS[i.role] ?? 'Editor')} · {t('Expires {{date}}', { date: format(new Date(i.expiresAt), 'd MMM, HH:mm') })}
                </p>
                <Button variant="ghost" size="sm" onClick={() => copy(inviteUrl(i.token))}>
                  <Copy className="h-4 w-4" /> {t('Copy')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="hover:text-destructive"
                  onClick={async () => {
                    await revokeInvite.mutateAsync(i.token);
                    if (newLink?.endsWith(i.token)) setNewLink(null);
                    toast.success(t('Invite link revoked'));
                  }}
                >
                  {t('Revoke')}
                </Button>
              </div>
            ))}
          </div>
        </Block>
      )}

      {!isOwner && (
        <Block title="Leave this workspace" description="You will lose access to its channels, posts and media. You can join again with a new invite link.">
          <Button
            variant="outline"
            className="border-destructive/60 text-destructive hover:bg-destructive hover:text-destructive-foreground"
            disabled={removeMember.isPending}
            onClick={async () => {
              await removeMember.mutateAsync({ ownerId: workspaceId!, memberId: user!.id });
              switchWorkspace(user!.id);
              toast.success(t('You left the workspace'));
            }}
          >
            <LogOut className="h-4 w-4" /> {t('Leave workspace')}
          </Button>
        </Block>
      )}
    </>
  );
}

function LegalSection() {
  const { t } = useTranslation();
  return (
    <Block title="Legal & privacy" description="How PostFlow Pro handles your data and your connected accounts.">
      <div className="divide-y divide-border/70 rounded-2xl border border-border/80">
        {[
          { to: '/terms', label: 'Terms of Service' },
          { to: '/privacy-policy', label: 'Privacy Policy' },
          { to: '/data-deletion', label: 'Data deletion instructions' },
        ].map((l) => (
          <Link key={l.to} to={l.to} className="flex items-center justify-between p-3 text-sm font-medium hover:bg-muted/50">
            {t(l.label)} <ArrowRight className="h-4 w-4 text-muted-foreground" />
          </Link>
        ))}
      </div>
    </Block>
  );
}

/* ---------- Page ---------- */

function SettingsNav({ section, onPick }: { section: SectionId; onPick: (id: SectionId) => void }) {
  const { t } = useTranslation();
  return (
    <nav className="space-y-6">
      <Link to="/dashboard" className="flex items-center gap-2 px-3 text-lg font-semibold">
        <ArrowLeft className="h-4 w-4" /> {t('Settings')}
      </Link>
      {SECTIONS.map((g) => (
        <div key={g.group}>
          <p className="mb-1 px-3 text-xs font-semibold text-muted-foreground">{t(g.group)}</p>
          {g.items.map((it) => (
            <button
              key={it.id}
              onClick={() => onPick(it.id)}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors max-md:min-h-11',
                section === it.id ? 'bg-card text-foreground shadow-soft' : 'text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground'
              )}
            >
              <it.icon className="h-4 w-4" /> {t(it.label)}
            </button>
          ))}
        </div>
      ))}
    </nav>
  );
}

export default function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('section');
  // Old links used ?section=delete: the delete flow now lives at the bottom of Profile.
  const section: SectionId = raw === 'delete' ? 'profile' : ALL_IDS.includes(raw as SectionId) ? (raw as SectionId) : 'profile';
  const [mobileOpen, setMobileOpen] = useState(false);
  const { t } = useTranslation();
  const pick = (id: SectionId) => {
    setParams({ section: id }, { replace: true });
    setMobileOpen(false);
  };
  const current = ALL_ITEMS.find((i) => i.id === section)!;
  useApplyAppTheme();

  return (
    <div className="app-shell flex min-h-screen bg-background">
      <aside className="app-aside sticky top-0 hidden h-screen w-60 shrink-0 overflow-y-auto border-r border-border/80 p-4 md:block">
        <SettingsNav section={section} onPick={pick} />
      </aside>
      <main className="min-w-0 flex-1">
        <div className="app-header sticky top-0 z-20 flex items-center gap-2 border-b border-border/80 bg-background/80 pb-1.5 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pt-[max(0.375rem,env(safe-area-inset-top))] backdrop-blur md:hidden">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={t('Open settings menu')}>
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-64 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
              <SettingsNav section={section} onPick={pick} />
            </SheetContent>
          </Sheet>
          <span className="font-semibold">{t(current.label)}</span>
        </div>
        <div className="mx-auto max-w-3xl animate-fade-up space-y-4 pb-[max(2rem,calc(env(safe-area-inset-bottom)+1.5rem))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-5 sm:space-y-6 sm:px-8 sm:py-8">
          <h1 className="hidden text-2xl font-semibold md:block">{t(current.label)}</h1>
          {section === 'profile' && <ProfileSection />}
          {section === 'preferences' && <PreferencesSection />}
          {section === 'notifications' && <NotificationsSection />}
          {section === 'channels' && <ChannelsSection />}
          {section === 'plan' && <PlanSection />}
          {section === 'tags' && <TagsSection />}
          {section === 'snippets' && <SnippetsSection />}
          {section === 'hashtags' && <HashtagsSection />}
          {section === 'links' && <LinksSection />}
          {section === 'bio' && <BioSection />}
          {section === 'team' && <TeamSection />}
          {section === 'legal' && <LegalSection />}
        </div>
      </main>
    </div>
  );
}
