// Autolists: turns the next items of each active list into ordinary scheduled posts for the coming
// 24 hours (process-scheduled then publishes them), and imports new items from the list's RSS feed.
// - Cron (header x-cron-secret, every 15 minutes): every active list.
// - App (user JWT + { autolist_id }): that list, right after it is saved or turned on.
// Items go out in turn: never-published ones first (oldest first), then, when the list repeats,
// the one published longest ago. Lists that don't repeat stop once every item went out.
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { readFeed } from '../_shared/feed.ts';
import { PUBLISHERS, requireRole } from '../_shared/workspace.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

/** Networks an autolist can post to on its own (TikTok needs the creator's choices on each post, YouTube a title). */
export const AUTOLIST_PLATFORMS = ['facebook', 'instagram', 'linkedin'];
const HORIZON_MS = 24 * 3600_000;
const FEED_EVERY_MS = 3600_000;
const FIRST_IMPORT = 10;

// deno-lint-ignore no-explicit-any
type Row = any;

/* ---------- Time zones ---------- */

function zonedParts(date: Date, tz: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: n('year'), m: n('month'), d: n('day'), h: n('hour'), mi: n('minute'), s: n('second') };
}

/** Offset of the time zone from UTC at this instant, in ms. */
function offsetMs(date: Date, tz: string): number {
  const p = zonedParts(date, tz);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(date.getTime() / 1000) * 1000;
}

/** The instant of a wall-clock time in a time zone. */
function zonedTime(y: number, m: number, d: number, h: number, mi: number, tz: string): Date {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const first = offsetMs(new Date(guess), tz);
  const second = offsetMs(new Date(guess - first), tz);
  return new Date(guess - second);
}

/** The list's slots after `from` and up to `to`, in order. */
export function slotsBetween(list: { times: string[]; days: number[]; time_zone: string }, from: Date, to: Date): Date[] {
  const tz = safeZone(list.time_zone);
  const start = zonedParts(from, tz);
  const out: Date[] = [];
  for (let i = 0; i < 3; i++) {
    const day = new Date(Date.UTC(start.y, start.m - 1, start.d + i));
    if (!list.days.includes(day.getUTCDay())) continue;
    for (const t of [...list.times].sort()) {
      const [h, mi] = t.split(':').map(Number);
      const at = zonedTime(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), h, mi, tz);
      if (at > from && at <= to) out.push(at);
    }
  }
  return out.sort((a, b) => a.getTime() - b.getTime());
}

function safeZone(tz: string): string {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

/* ---------- Feed ---------- */

async function importFeed(admin: Row, list: Row): Promise<number> {
  const feed = await readFeed(list.feed_url);
  let items = feed.items.filter((i) => i.link && (i.title || i.summary));
  // First import: only the latest posts, not the whole archive
  if (!list.feed_checked_at) items = items.slice(0, FIRST_IMPORT);
  if (!items.length) return 0;
  const rows = items.map((i) => {
    const published = i.publishedAt ? Date.parse(i.publishedAt) : NaN;
    return {
      autolist_id: list.id,
      user_id: list.user_id,
      caption: `${i.title || i.summary}\n\n${i.link}`,
      source: 'rss',
      source_guid: i.link,
      // Oldest first among the new ones
      position: Number.isFinite(published) ? published / 1000 : Date.now() / 1000,
    };
  });
  const { data, error } = await admin
    .from('autolist_items')
    .upsert(rows, { onConflict: 'autolist_id,source_guid', ignoreDuplicates: true })
    .select('id');
  if (error) throw error;
  return data?.length ?? 0;
}

/* ---------- Planning ---------- */

async function nextItem(admin: Row, list: Row): Promise<Row | null> {
  let q = admin
    .from('autolist_items')
    .select('id, caption, media_id, times_scheduled, media_assets(type)')
    .eq('autolist_id', list.id)
    .order('times_scheduled', { ascending: true })
    .order('position', { ascending: true })
    .limit(1);
  if (!list.repeat) q = q.eq('times_scheduled', 0);
  const { data, error } = await q;
  if (error) throw error;
  return data?.[0] ?? null;
}

/** Plans the list's slots of the next 24 hours. Returns the number of posts created and the problem, if any. */
async function planList(admin: Row, list: Row, now: Date): Promise<{ planned: number; error: string | null }> {
  const from = list.planned_until && new Date(list.planned_until) > now ? new Date(list.planned_until) : now;
  const slots = slotsBetween(list, from, new Date(now.getTime() + HORIZON_MS));
  if (!slots.length) return { planned: 0, error: null };

  const { data: accounts } = await admin
    .from('social_accounts')
    .select('id, platform')
    .eq('user_id', list.user_id)
    .eq('connected', true)
    .in('id', list.account_ids ?? [])
    .in('platform', AUTOLIST_PLATFORMS);
  if (!accounts?.length) return { planned: 0, error: 'No connected channel in this list' };

  const { data: profile } = await admin.from('profiles').select('post_limit').eq('id', list.user_id).maybeSingle();
  const { count } = await admin.from('posts').select('id', { count: 'exact', head: true }).eq('user_id', list.user_id);
  let used = count ?? 0;
  const limit = profile?.post_limit ?? 10;

  let planned = 0;
  for (const slot of slots) {
    if (used >= limit) return { planned, error: 'Post limit reached' };
    const item = await nextItem(admin, list);
    if (!item) return { planned, error: list.repeat ? 'This list is empty' : null };
    // Instagram needs an image or a video
    const targets = accounts.filter((a: Row) => a.platform !== 'instagram' || item.media_id);
    if (!targets.length) {
      // Skip this item for this slot so the list doesn't get stuck on it
      await admin.from('autolist_items').update({ times_scheduled: item.times_scheduled + 1 }).eq('id', item.id);
      continue;
    }
    const { data: post, error } = await admin
      .from('posts')
      .insert({
        user_id: list.user_id,
        caption: item.caption,
        hashtags: [],
        media_id: item.media_id,
        extra_media_ids: [],
        scheduled_at: slot.toISOString(),
        status: 'scheduled',
        tag_ids: [],
        created_by: list.created_by,
        autolist_id: list.id,
        autolist_item_id: item.id,
      })
      .select('id')
      .single();
    if (error) throw error;
    const { error: ppError } = await admin.from('platform_posts').insert(
      targets.map((a: Row) => ({ post_id: post.id, platform: a.platform, account_id: a.id, status: 'pending', metadata: {} }))
    );
    if (ppError) {
      await admin.from('posts').delete().eq('id', post.id);
      throw ppError;
    }
    await admin
      .from('autolist_items')
      .update({ times_scheduled: item.times_scheduled + 1, last_scheduled_at: slot.toISOString() })
      .eq('id', item.id);
    await admin.from('autolists').update({ planned_until: slot.toISOString() }).eq('id', list.id);
    list.planned_until = slot.toISOString();
    used++;
    planned++;
  }
  return { planned, error: null };
}

async function runList(admin: Row, list: Row, now: Date) {
  const patch: Record<string, unknown> = {};
  let imported = 0;
  let problem: string | null = null;
  if (list.feed_url && (!list.feed_checked_at || now.getTime() - new Date(list.feed_checked_at).getTime() > FEED_EVERY_MS)) {
    try {
      imported = await importFeed(admin, list);
    } catch (e) {
      problem = `Feed: ${(e as Error).message}`;
    }
    patch.feed_checked_at = now.toISOString();
  }
  const { planned, error } = await planList(admin, list, now);
  patch.last_error = problem ?? error;
  await admin.from('autolists').update(patch).eq('id', list.id);
  return { id: list.id, imported, planned, error: patch.last_error };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const cronSecret = Deno.env.get('CRON_SECRET');
    const fromCron = !!cronSecret && req.headers.get('x-cron-secret') === cronSecret;
    const now = new Date();

    let query = admin.from('autolists').select('*').eq('active', true);
    if (!fromCron) {
      const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
        global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      });
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return json({ error: 'Unauthorized' }, 401);
      const body = await req.json().catch(() => ({}));
      if (typeof body.autolist_id !== 'string') return json({ error: 'Missing autolist_id' }, 400);
      const { data: list } = await admin.from('autolists').select('user_id').eq('id', body.autolist_id).maybeSingle();
      if (!list) return json({ error: 'List not found' }, 404);
      await requireRole(admin, user.id, list.user_id, PUBLISHERS);
      query = query.eq('id', body.autolist_id);
    }

    const { data: lists, error } = await query;
    if (error) throw error;
    const results = [];
    for (const list of lists ?? []) {
      try {
        results.push(await runList(admin, list, now));
      } catch (e) {
        console.error('autolist', list.id, (e as Error).message);
        await admin.from('autolists').update({ last_error: (e as Error).message }).eq('id', list.id);
        results.push({ id: list.id, error: (e as Error).message });
      }
    }
    return json({ results });
  } catch (err) {
    const message = (err as Error).message;
    return json({ error: message }, /does not allow/.test(message) ? 403 : 400);
  }
});
