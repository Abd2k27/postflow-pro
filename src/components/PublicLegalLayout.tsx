import { ReactNode, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUp, CalendarDays, Clock, FileText, Mail, ShieldCheck, Trash2 } from 'lucide-react';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { SUPPORT_EMAIL } from '@/lib/site';
import { cn } from '@/lib/utils';

export type LegalSectionContent = {
  title: string;
  paragraphs: string[];
  items?: string[];
};

const DOCUMENTS = [
  { to: '/terms', label: 'Terms of Service', icon: FileText },
  { to: '/privacy-policy', label: 'Privacy Policy', icon: ShieldCheck },
  { to: '/data-deletion', label: 'Data Deletion', icon: Trash2 },
];

/** "3. Your Content" → { number: "3", text: "Your Content" } */
function splitTitle(title: string) {
  const m = title.match(/^(\d+)\.\s*(.*)$/);
  return m ? { number: m[1], text: m[2] } : { number: null, text: title };
}

export const sectionId = (title: string) =>
  splitTitle(title)
    .text.toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

type PublicLegalLayoutProps = {
  title: string;
  description: string;
  lastUpdated: string;
  /** Section titles, for the table of contents. */
  toc: string[];
  /** Approximate number of words, for the reading time. */
  words?: number;
  children: ReactNode;
};

export function PublicLegalLayout({ title, description, lastUpdated, toc, words, children }: PublicLegalLayoutProps) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = `${title} | PostFlow Pro`;
  }, [title]);
  const minutes = words ? Math.max(1, Math.round(words / 220)) : null;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="container pt-6">
          <div className="relative overflow-hidden rounded-[2rem] bg-pastel-sky px-6 py-12 sm:px-12 sm:py-16">
            <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-pastel-lilac/70 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-20 right-24 h-56 w-56 rounded-full bg-pastel-mint/70 blur-2xl" />
            <div className="relative max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-card/80 px-3 py-1 text-xs font-semibold">
                <ShieldCheck className="h-3.5 w-3.5" /> {t('Legal')}
              </span>
              <h1 className="mt-4 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">{title}</h1>
              <p className="mt-4 text-base leading-7 text-foreground/70 sm:text-lg">{description}</p>
              <div className="mt-6 flex flex-wrap gap-2 text-xs font-medium">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-card/80 px-3 py-1.5">
                  <CalendarDays className="h-3.5 w-3.5" /> {t('Last updated: {{date}}', { date: lastUpdated })}
                </span>
                {minutes && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-card/80 px-3 py-1.5">
                    <Clock className="h-3.5 w-3.5" /> {t('{{count}} min read', { count: minutes })}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Switch between documents */}
          <nav className="mt-6 flex flex-wrap gap-2" aria-label={t('Legal')}>
            {DOCUMENTS.map((d) => (
              <Link
                key={d.to}
                to={d.to}
                aria-current={pathname === d.to ? 'page' : undefined}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
                  pathname === d.to
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground'
                )}
              >
                <d.icon className="h-4 w-4" /> {t(d.label)}
              </Link>
            ))}
          </nav>
        </section>

        <section className="container grid gap-10 py-10 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-14">
          {/* Table of contents */}
          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('On this page')}</p>
              <ol className="space-y-1 border-l border-border text-sm">
                {toc.map((title) => {
                  const { number, text } = splitTitle(title);
                  return (
                    <li key={title}>
                      <a
                        href={`#${sectionId(title)}`}
                        className="-ml-px flex gap-2 border-l border-transparent py-1 pl-4 text-muted-foreground transition-colors hover:border-foreground hover:text-foreground"
                      >
                        {number && <span className="tabular-nums text-muted-foreground/70">{number}.</span>}
                        <span>{text}</span>
                      </a>
                    </li>
                  );
                })}
              </ol>
            </div>
          </aside>

          <article className="min-w-0 max-w-3xl space-y-10">
            {children}

            {/* Contact */}
            <div className="flex flex-col gap-4 rounded-2xl bg-pastel-lilac/70 p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold">{t('Questions about this document?')}</p>
                <p className="mt-1 text-sm text-foreground/70">{t('Write to us and we will answer within a few days.')}</p>
              </div>
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="inline-flex shrink-0 items-center gap-2 rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-background transition-opacity hover:opacity-90"
              >
                <Mail className="h-4 w-4" /> {SUPPORT_EMAIL}
              </a>
            </div>

            <a href="#top" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
              <ArrowUp className="h-4 w-4" /> {t('Back to top')}
            </a>
          </article>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

/** A highlighted note at the top of a document. */
export function LegalCallout({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-soft">
      <p className="text-xs font-semibold uppercase tracking-wider text-primary">{label}</p>
      <p className="mt-2 leading-7 text-muted-foreground">{children}</p>
    </div>
  );
}

/** Renders the URLs in a legal text as links. */
function linkify(text: string): ReactNode {
  return text.split(/(https:\/\/[^\s)]+[^\s).,;:])/).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part} target="_blank" rel="noreferrer" className="break-words text-primary underline-offset-4 hover:underline">
        {part}
      </a>
    ) : (
      part
    ),
  );
}

export function LegalSection({ section, children }: { section: LegalSectionContent; children?: ReactNode }) {
  const { number, text } = splitTitle(section.title);
  return (
    <section id={sectionId(section.title)} className="scroll-mt-24 space-y-3">
      <h2 className="flex items-start gap-3 text-xl font-semibold tracking-tight text-foreground">
        {number && (
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
            {number}
          </span>
        )}
        <span>{text}</span>
      </h2>
      <div className={cn('space-y-3', number && 'sm:pl-10')}>
        {section.paragraphs.map((paragraph) => (
          <p key={paragraph} className="leading-7 text-muted-foreground">
            {linkify(paragraph)}
          </p>
        ))}
        {section.items && (
          <ul className="space-y-2 pl-5 text-muted-foreground marker:text-primary list-disc">
            {section.items.map((item) => (
              <li key={item} className="leading-7">
                {linkify(item)}
              </li>
            ))}
          </ul>
        )}
        {children}
      </div>
    </section>
  );
}

/** Word count of sections, for the reading time. */
export const countWords = (sections: LegalSectionContent[]) =>
  sections.reduce((n, s) => n + [s.title, ...s.paragraphs, ...(s.items ?? [])].join(' ').split(/\s+/).length, 0);
