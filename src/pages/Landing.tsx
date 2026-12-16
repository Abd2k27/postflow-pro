import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  Lock,
  Sparkles,
  Users,
} from 'lucide-react';
import { PlatformIcons, PLATFORM_TILE } from '@/components/PlatformIcon';
import { SUPPORT_EMAIL } from '@/lib/site';
import { cn } from '@/lib/utils';
import { PLATFORM_CONFIG, type Platform } from '@/types/post';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';

const LIVE: { id: Platform; name: string }[] = [
  { id: 'facebook', name: 'Facebook' },
  { id: 'instagram', name: 'Instagram' },
  { id: 'tiktok', name: 'TikTok' },
];

const faqs = [
  {
    q: 'Which platforms are supported?',
    a: 'Facebook Pages, Instagram professional accounts (Business or Creator) and TikTok. X and YouTube Shorts are on the way.',
  },
  {
    q: 'Can I post to a personal Facebook profile or a personal Instagram account?',
    a: 'No. Meta only allows apps to publish to Facebook Pages and to Instagram Business or Creator accounts linked to a Page. Switching an Instagram account to professional is free and takes a minute.',
  },
  {
    q: 'Is PostFlow Pro safe for my accounts?',
    a: 'Yes. We only use the official Meta and TikTok APIs, sign-in happens on their own pages, and we never see your passwords. You can disconnect a channel at any time.',
  },
  {
    q: 'How much does it cost?',
    a: 'PostFlow Pro is free during early access. Paid plans with higher limits will come later, and early users will be the first to know.',
  },
  {
    q: 'Can I delete my data?',
    a: 'Yes. You can delete your account from Settings at any time, and it removes your posts, media and connected channels.',
  },
];

/* ---------- Small product visuals (pure UI, no screenshots) ---------- */

function ChannelDot({ id, size = 'sm' }: { id: Platform; size?: 'sm' | 'md' }) {
  const Icon = PlatformIcons[id];
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full',
        size === 'sm' ? 'h-5 w-5' : 'h-7 w-7',
        PLATFORM_TILE[id]
      )}
    >
      <Icon className={size === 'sm' ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5'} />
    </span>
  );
}

function PostChip({ id, time, text, tone }: { id: Platform; time: string; text: string; tone: string }) {
  return (
    <div className="rounded-xl border border-border/80 bg-card p-2 shadow-soft">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold text-muted-foreground">
        <ChannelDot id={id} /> {time}
      </div>
      <p className="mt-1 line-clamp-2 text-[11px] leading-snug">{text}</p>
      <div className={cn('mt-1.5 h-8 rounded-lg', tone)} />
    </div>
  );
}

function CalendarMock() {
  const { t } = useTranslation();
  const days = ['Mon 14', 'Tue 15', 'Wed 16', 'Thu 17', 'Fri 18'];
  return (
    <div className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-lift">
      <div className="flex items-center justify-between border-b border-border/80 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-bold">
          <CalendarDays className="h-4 w-4" /> {t('Publish')}
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden rounded-full border border-border px-3 py-1 text-[11px] font-medium sm:inline">{t('Week')}</span>
          <span className="rounded-full bg-primary px-3 py-1 text-[11px] font-semibold text-primary-foreground">{t('+ New post')}</span>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 p-3 sm:grid-cols-5">
        {days.map((d, i) => (
          <div key={d} className={cn('space-y-2', i > 2 && 'hidden sm:block')}>
            <p className={cn('text-center text-[11px] font-semibold', i === 1 ? 'text-primary' : 'text-muted-foreground')}>{d}</p>
            {i === 0 && <PostChip id="instagram" time="9:00" text="New drop this Friday ✨" tone="bg-pastel-peach" />}
            {i === 1 && <PostChip id="tiktok" time="12:30" text="Behind the scenes, part 2" tone="bg-pastel-lilac" />}
            {i === 1 && <PostChip id="facebook" time="18:00" text="Store hours this week" tone="bg-pastel-sky" />}
            {i === 2 && <PostChip id="facebook" time="10:00" text="We're hiring a designer" tone="bg-pastel-mint" />}
            {i === 3 && <PostChip id="instagram" time="9:30" text="Customer story: Léa" tone="bg-pastel-sun" />}
            {i === 4 && <PostChip id="tiktok" time="17:00" text="Weekend tips 🎥" tone="bg-pastel-teal" />}
            {i === 4 && <PostChip id="instagram" time="19:00" text="Friday giveaway" tone="bg-pastel-lilac" />}
          </div>
        ))}
      </div>
    </div>
  );
}

function ComposerMock() {
  const { t } = useTranslation();
  return (
    <div className="w-full max-w-sm rounded-2xl border border-border/80 bg-card p-4 shadow-lift">
      <div className="flex gap-1.5">
        {LIVE.map((p) => (
          <span key={p.id} className="rounded-full ring-2 ring-primary ring-offset-2 ring-offset-card">
            <ChannelDot id={p.id} size="md" />
          </span>
        ))}
      </div>
      <p className="mt-3 rounded-xl border border-border/80 p-3 text-xs leading-relaxed">
        {t('Kiln opening Friday — come by from 10 for first pick ✨')}
      </p>
      <div className="mt-3 flex items-center justify-between">
        <span className="text-[11px] text-muted-foreground">{t('Fri, 9:00 AM')}</span>
        <span className="rounded-full bg-primary px-3 py-1 text-[11px] font-semibold text-primary-foreground">{t('Schedule')}</span>
      </div>
    </div>
  );
}

function StatusMock() {
  return (
    <div className="w-full max-w-sm space-y-2">
      {LIVE.map((p, i) => (
        <div key={p.id} className="flex items-center gap-3 rounded-2xl border border-border/80 bg-card px-3 py-2.5 shadow-soft">
          <ChannelDot id={p.id} size="md" />
          <div className="flex-1 text-xs">
            <p className="font-semibold">{p.name}</p>
            <p className="text-muted-foreground">{['Published · 2 min ago', 'Published · just now', 'Processing video…'][i]}</p>
          </div>
          {i < 2 ? (
            <CheckCircle2 className="h-4 w-4 text-success" />
          ) : (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          )}
        </div>
      ))}
    </div>
  );
}

function WeekMock() {
  const days: { d: string; posts: [Platform, string, string][] }[] = [
    { d: 'Mon', posts: [['instagram', '9:00', 'bg-pastel-peach']] },
    { d: 'Tue', posts: [['tiktok', '12:30', 'bg-pastel-lilac'], ['facebook', '18:00', 'bg-pastel-sky']] },
    { d: 'Wed', posts: [['facebook', '10:00', 'bg-pastel-mint']] },
  ];
  return (
    <div className="grid w-full max-w-sm grid-cols-3 gap-2 rounded-2xl border border-border/80 bg-card p-3 shadow-lift">
      {days.map((day) => (
        <div key={day.d} className="space-y-2">
          <p className="text-center text-[11px] font-semibold text-muted-foreground">{day.d}</p>
          {day.posts.map(([id, t, tone]) => (
            <div key={t} className="rounded-xl border border-border/80 p-1.5">
              <div className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
                <ChannelDot id={id} /> {t}
              </div>
              <div className={cn('mt-1.5 h-7 rounded-lg', tone)} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function MediaMock() {
  const tones = ['bg-pastel-peach', 'bg-pastel-sky', 'bg-pastel-lilac', 'bg-pastel-mint', 'bg-pastel-sun', 'bg-pastel-teal'];
  return (
    <div className="grid w-full max-w-[260px] grid-cols-3 gap-2 rounded-2xl border border-border/80 bg-card p-3 shadow-lift">
      {tones.map((t, i) => (
        <div key={t} className={cn('relative aspect-square rounded-xl', t)}>
          {i === 1 && (
            <span className="absolute inset-0 m-auto flex h-6 w-6 items-center justify-center rounded-full bg-foreground/60 text-[8px] text-white">▶</span>
          )}
        </div>
      ))}
    </div>
  );
}

const pillars = [
  {
    eyebrow: 'Publish',
    title: 'One post, every channel',
    text: 'Write once, pick Facebook, Instagram and TikTok, and publish in a single click — or schedule it for later.',
    bg: 'bg-pastel-lilac',
    visual: <ComposerMock />,
  },
  {
    eyebrow: 'Plan',
    title: 'See your whole week at a glance',
    text: 'Every post you have scheduled or published, laid out on a clean calendar so nothing slips.',
    bg: 'bg-pastel-mint',
    visual: <WeekMock />,
  },
  {
    eyebrow: 'Track',
    title: 'Know exactly what went out',
    text: 'Live status for every channel, clear errors in plain words, and one-click retry when a platform says no.',
    bg: 'bg-pastel-sun',
    visual: <StatusMock />,
  },
  {
    eyebrow: 'Organize',
    title: 'Your media, always at hand',
    text: 'Keep photos and videos in one library and reuse them in new posts without hunting through folders.',
    bg: 'bg-pastel-sky',
    visual: <MediaMock />,
  },
];

const upcoming = [
  { icon: Sparkles, title: 'AI Assistant', text: 'Draft, rewrite and adapt captions for each platform.', bg: 'bg-pastel-peach' },
  { icon: BarChart3, title: 'Post insights', text: 'Likes and comments for every post, in one view.', bg: 'bg-pastel-lilac' },
  { icon: Users, title: 'Team workspace', text: 'Invite teammates, review and approve posts together.', bg: 'bg-pastel-teal' },
];

/* Floating channel tiles around the hero */
const floating: { id: Platform; className: string }[] = [
  { id: 'instagram', className: 'left-[6%] top-[18%] -rotate-6' },
  { id: 'facebook', className: 'right-[8%] top-[14%] rotate-6' },
  { id: 'tiktok', className: 'left-[12%] bottom-[14%] rotate-3' },
  { id: 'youtube', className: 'right-[12%] bottom-[18%] -rotate-3 opacity-60' },
  { id: 'twitter', className: 'left-[30%] top-[4%] rotate-2 opacity-60' },
];

export default function Landing() {
  const { t } = useTranslation();
  const { session } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');

  useEffect(() => {
    if (session) navigate('/dashboard');
  }, [session, navigate]);

  const startSignup = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(email ? `/signup?email=${encodeURIComponent(email)}` : '/signup');
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Navbar */}
      <header className="sticky top-0 z-50 w-full bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="container flex h-16 items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/Postflow_Pro.png" alt={t('PostFlow Pro')} className="h-8 w-8 rounded-lg object-cover" />
            <span className="whitespace-nowrap text-lg font-bold tracking-tight">{t('PostFlow Pro')}</span>
          </Link>
          <nav className="hidden items-center gap-8 text-sm font-medium text-muted-foreground lg:flex">
            <a href="#features" className="transition-colors hover:text-foreground">{t('Features')}</a>
            <a href="#channels" className="transition-colors hover:text-foreground">{t('Channels')}</a>
            <a href="#pricing" className="transition-colors hover:text-foreground">{t('Pricing')}</a>
            <a href="#faq" className="transition-colors hover:text-foreground">{t('FAQ')}</a>
          </nav>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <Link to="/login" className="hidden sm:block">
              <Button variant="outline" size="sm">{t('Log in')}</Button>
            </Link>
            <Link to="/signup">
              <Button size="sm">{t('Get started for free')}</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          {floating.map((f) => {
            const Icon = PlatformIcons[f.id];
            return (
              <span
                key={f.id}
                className={cn(
                  'absolute hidden h-14 w-14 items-center justify-center rounded-2xl border border-border/80 bg-card shadow-soft md:flex',
                  f.className
                )}
              >
                <span className={cn('flex h-9 w-9 items-center justify-center rounded-xl', PLATFORM_TILE[f.id])}>
                  <Icon className="h-5 w-5" />
                </span>
              </span>
            );
          })}
          <div className="container relative flex flex-col items-center py-20 text-center md:py-28">
            <h1 className="text-balance max-w-3xl animate-fade-up text-5xl font-semibold leading-[1.05] tracking-[-0.035em] sm:text-6xl md:text-7xl">
              {t('Create once. Publish everywhere.')}
            </h1>
            <p className="text-balance mt-6 max-w-xl animate-fade-up text-lg text-muted-foreground [animation-delay:100ms]">
              {t('Plan, schedule and publish to Facebook, Instagram and TikTok from one calm, simple workspace.')}
            </p>
            <form
              onSubmit={startSignup}
              className="mt-10 flex w-full max-w-md animate-fade-up items-center gap-2 rounded-full border border-border bg-card p-1.5 shadow-soft [animation-delay:200ms]"
            >
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('Enter your email…')}
                aria-label={t('Email')}
                className="min-w-0 flex-1 bg-transparent px-4 text-sm outline-none placeholder:text-muted-foreground"
              />
              <Button type="submit" className="shrink-0">
                {t('Get started')} <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
            <p className="mt-3 text-xs text-muted-foreground">{t('Free during early access · No credit card required')}</p>
          </div>
        </section>

        {/* Product preview on pastel block */}
        <section className="container">
          <div className="rounded-[2rem] bg-pastel-sky px-4 pt-8 sm:px-10 sm:pt-12">
            <div className="mx-auto max-w-4xl translate-y-0">
              <CalendarMock />
            </div>
            <div className="h-8 sm:h-12" />
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-muted-foreground">
            <span className="flex items-center gap-2"><Lock className="h-4 w-4" /> {t('Official Meta & TikTok APIs')}</span>
            <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" /> {t('Approved by Meta App Review')}</span>
            <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" /> {t('TikTok Content Posting API')}</span>
          </div>
        </section>

        {/* Pillars */}
        <section id="features" className="container scroll-mt-20 py-24">
          <p className="text-center text-sm font-semibold uppercase tracking-widest text-muted-foreground">{t('Core features')}</p>
          <h2 className="text-balance mx-auto mt-3 max-w-2xl text-center text-4xl font-semibold tracking-tight sm:text-5xl">
            {t('Everything you need to post consistently')}
          </h2>
          <div className="mt-14 grid gap-6 md:grid-cols-2">
            {pillars.map((p) => (
              <article key={p.title} className="flex flex-col overflow-hidden rounded-[1.75rem] border border-border/80 bg-card">
                <div className={cn('flex h-64 items-center justify-center overflow-hidden px-6', p.bg)}>{p.visual}</div>
                <div className="p-7">
                  <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t(p.eyebrow)}</p>
                  <h3 className="mt-2 text-2xl font-semibold tracking-tight">{t(p.title)}</h3>
                  <p className="mt-3 leading-relaxed text-muted-foreground">{t(p.text)}</p>
                </div>
              </article>
            ))}
          </div>

          <h3 className="mt-20 text-center text-3xl font-semibold tracking-tight">{t('…and more on the way')}</h3>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {upcoming.map((u) => (
              <div key={u.title} className="overflow-hidden rounded-[1.5rem] border border-border/80 bg-card">
                <div className={cn('flex h-28 items-center justify-center', u.bg)}>
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-card shadow-soft">
                    <u.icon className="h-5 w-5" />
                  </span>
                </div>
                <div className="p-6">
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold">{t(u.title)}</h4>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{t('Coming soon')}</span>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">{t(u.text)}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Channels */}
        <section id="channels" className="container scroll-mt-20">
          <div className="rounded-[2rem] bg-secondary px-6 py-14 text-center">
            <h2 className="text-3xl font-semibold tracking-tight">{t('Connect your channels')}</h2>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {(['facebook', 'instagram', 'tiktok', 'twitter', 'youtube'] as Platform[]).map((id) => {
                const Icon = PlatformIcons[id];
                const soon = id === 'twitter' || id === 'youtube';
                return (
                  <div key={id} className={cn('flex items-center gap-2.5 rounded-full border border-border/80 bg-card py-2 pl-2 pr-4 text-sm font-semibold shadow-soft', soon && 'opacity-60')}>
                    <span className={cn('flex h-8 w-8 items-center justify-center rounded-full', PLATFORM_TILE[id])}>
                      <Icon className="h-4 w-4" />
                    </span>
                    {id === 'twitter' ? 'X' : PLATFORM_CONFIG[id].label}
                    {soon && <span className="text-xs font-medium text-muted-foreground">{t('soon')}</span>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Security — dark block */}
        <section className="container py-24">
          <div className="grid items-center gap-10 rounded-[2rem] bg-foreground p-8 text-background md:grid-cols-2 md:p-14">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-background/60">{t('Security · Privacy')}</p>
              <h2 className="text-balance mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                {t('Your accounts stay yours.')}
              </h2>
              <p className="mt-4 text-background/70">
                {t("PostFlow Pro publishes through Meta's Graph API and TikTok's Content Posting API. You sign in on their pages, approve exactly what we can do, and can revoke access at any time.")}
              </p>
            </div>
            <ul className="space-y-3 text-sm">
              {[
                'We never see or store your passwords',
                'Only the permissions needed to publish',
                'Disconnect a channel in one click',
                'Delete your account and data at any time',
              ].map((item) => (
                <li key={item} className="flex items-center gap-3 rounded-2xl bg-background/10 px-4 py-3">
                  <Check className="h-4 w-4 shrink-0 text-pastel-mint" />
                  {t(item)}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="container scroll-mt-20 pb-24">
          <h2 className="text-balance text-center text-4xl font-semibold tracking-tight sm:text-5xl">{t('Simple pricing')}</h2>
          <p className="mt-4 text-center text-muted-foreground">{t("Free while we're in early access. Paid plans will add higher limits.")}</p>
          <div className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-2">
            <div className="rounded-[1.75rem] border-2 border-foreground bg-card p-8">
              <span className="rounded-full bg-pastel-mint px-3 py-1 text-xs font-semibold">{t('Available now')}</span>
              <h3 className="mt-5 text-lg font-semibold">{t('Free')}</h3>
              <p className="mt-2 flex items-baseline gap-2">
                <span className="text-5xl font-semibold tracking-tight">$0</span>
                <span className="text-muted-foreground">{t('during early access')}</span>
              </p>
              <ul className="mt-8 space-y-3 text-sm">
                {['Facebook, Instagram & TikTok', 'Up to 3 social accounts', 'Publish now or schedule', 'Calendar & media library', 'Email support'].map((f) => (
                  <li key={f} className="flex items-center gap-3"><Check className="h-4 w-4" /> {t(f)}</li>
                ))}
              </ul>
              <Link to="/signup" className="mt-8 block">
                <Button className="w-full" size="lg">{t('Get started for free')}</Button>
              </Link>
            </div>
            <div className="rounded-[1.75rem] border border-border/80 bg-card p-8">
              <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">{t('Coming soon')}</span>
              <h3 className="mt-5 text-lg font-semibold">{t('Pro')}</h3>
              <p className="mt-2 text-5xl font-semibold tracking-tight text-muted-foreground/50">{t('Soon')}</p>
              <ul className="mt-8 space-y-3 text-sm text-muted-foreground">
                {['More social accounts and posts', 'Several accounts per network', 'Priority support'].map((f) => (
                  <li key={f} className="flex items-center gap-3"><Check className="h-4 w-4" /> {t(f)}</li>
                ))}
              </ul>
              <a href={`mailto:${SUPPORT_EMAIL}?subject=PostFlow%20Pro%20%E2%80%94%20Pro%20plan`} className="mt-8 block">
                <Button variant="outline" className="w-full" size="lg">{t('Get notified')}</Button>
              </a>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="container scroll-mt-20 pb-24">
          <div className="mx-auto max-w-2xl">
            <h2 className="text-center text-4xl font-semibold tracking-tight">{t('FAQs')}</h2>
            <Accordion type="single" collapsible className="mt-10">
              {faqs.map((f, i) => (
                <AccordionItem key={f.q} value={`q${i}`}>
                  <AccordionTrigger className="text-left font-semibold">{t(f.q)}</AccordionTrigger>
                  <AccordionContent className="leading-relaxed text-muted-foreground">{t(f.a)}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </section>

        {/* Final CTA */}
        <section className="container pb-24">
          <div className="rounded-[2rem] bg-pastel-lilac px-8 py-16 text-center md:py-20">
            <h2 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">{t('Grow your presence with confidence')}</h2>
            <p className="mx-auto mt-4 max-w-lg text-muted-foreground">
              {t('Connect your channels in a couple of minutes and publish your first post today.')}
            </p>
            <Link to="/signup" className="mt-8 inline-block">
              <Button size="lg">{t('Get started for free')} <ArrowRight className="h-4 w-4" /></Button>
            </Link>
            <p className="mt-3 text-xs text-muted-foreground">{t('No credit card needed.')}</p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/80">
        <div className="container flex flex-col gap-8 py-12 md:flex-row md:items-start md:justify-between">
          <div className="max-w-xs space-y-3">
            <div className="flex items-center gap-2.5">
              <img src="/Postflow_Pro.png" alt={t('PostFlow Pro')} className="h-7 w-7 rounded-lg object-cover" />
              <span className="font-bold tracking-tight">{t('PostFlow Pro')}</span>
            </div>
            <p className="text-sm text-muted-foreground">
              {t('Publish and schedule to Facebook, Instagram and TikTok from one place.')}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-10 text-sm sm:grid-cols-3">
            <div className="space-y-2">
              <p className="font-semibold">{t('Product')}</p>
              <a href="#features" className="block text-muted-foreground hover:text-foreground">{t('Features')}</a>
              <a href="#pricing" className="block text-muted-foreground hover:text-foreground">{t('Pricing')}</a>
              <Link to="/signup" className="block text-muted-foreground hover:text-foreground">{t('Sign up')}</Link>
            </div>
            <div className="space-y-2">
              <p className="font-semibold">{t('Legal')}</p>
              <Link to="/terms" className="block text-muted-foreground hover:text-foreground">{t('Terms of Service')}</Link>
              <Link to="/privacy-policy" className="block text-muted-foreground hover:text-foreground">{t('Privacy Policy')}</Link>
              <Link to="/data-deletion" className="block text-muted-foreground hover:text-foreground">{t('Data Deletion')}</Link>
            </div>
            <div className="space-y-2">
              <p className="font-semibold">{t('Contact')}</p>
              <a href={`mailto:${SUPPORT_EMAIL}`} className="block text-muted-foreground hover:text-foreground">{t('Support')}</a>
            </div>
          </div>
        </div>
        <div className="container border-t border-border/80 py-6 text-xs text-muted-foreground">
          © {new Date().getFullYear()} PostFlow Pro. Facebook and Instagram are trademarks of Meta Platforms, Inc. TikTok is a trademark of ByteDance Ltd.
        </div>
      </footer>
    </div>
  );
}
