// Post insights: fetch likes / comments / shares, and reach / views, of published posts from Facebook,
// Instagram, TikTok and YouTube.
// - Cron (header x-cron-secret): every workspace, posts published in the last 90 days.
// - App (user JWT + workspace_id): the caller's workspace, now (at most once every 10 minutes per post).
// Reach / views need read_insights (Facebook) and instagram_manage_insights (Instagram): without
// them (connections made before they were requested) they are simply left out.
// YouTube (youtube.readonly): views, likes and comments. YouTube API policies forbid keeping its
// statistics more than 30 days without refreshing them: older ones are cleared by the cron.
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { fetchTikTokPublishStatus } from '../_shared/tiktok.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { freshGoogleToken } from '../_shared/google.ts';
import { GRAPH, pagesFor, type MetaPage } from '../_shared/meta.ts';
import { resolveWorkspace } from '../_shared/workspace.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const SUPPORTED = ['facebook', 'instagram', 'tiktok', 'youtube'];
const WINDOW_DAYS = 90;

interface Metrics {
  likes: number;
  comments: number;
  shares?: number;
  /** Unique accounts that saw the post */
  reach?: number;
  /** Times the post was displayed / played */
  views?: number;
  url?: string;
}

/** Values of an /insights answer, by metric name. */
// deno-lint-ignore no-explicit-any
function insightValues(body: any): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of body?.data ?? []) {
    const v = m.values?.[0]?.value ?? m.total_value?.value;
    if (typeof v === 'number') out[m.name] = v;
  }
  return out;
}

/** First metric set Meta accepts (metric names change between API versions). */
async function firstInsights(path: string, metricSets: string[], token: string): Promise<Record<string, number>> {
  for (const metrics of metricSets) {
    const body = await graph(`${path}?metric=${metrics}`, token);
    if (!body.error) return insightValues(body);
  }
  return {};
}

async function facebookReach(postId: string, token: string, isVideo: boolean): Promise<Pick<Metrics, 'reach' | 'views'>> {
  if (isVideo) {
    const v = await firstInsights(`${postId}/video_insights`, ['total_video_impressions_unique,total_video_views'], token);
    return { reach: v.total_video_impressions_unique, views: v.total_video_views };
  }
  const v = await firstInsights(
    `${postId}/insights`,
    ['post_total_media_view_unique,post_media_view', 'post_impressions_unique,post_impressions'],
    token
  );
  return { reach: v.post_total_media_view_unique ?? v.post_impressions_unique, views: v.post_media_view ?? v.post_impressions };
}

async function instagramReach(mediaId: string, token: string): Promise<Pick<Metrics, 'reach' | 'views'>> {
  const v = await firstInsights(`${mediaId}/insights`, ['reach,views', 'reach'], token);
  return { reach: v.reach, views: v.views };
}

/** Leaves out the values Meta did not give. */
const defined = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;

async function graph(path: string, token: string): Promise<any> {
  const sep = path.includes('?') ? '&' : '?';
  const res = await fetch(`${GRAPH}/${path}${sep}access_token=${encodeURIComponent(token)}`);
  return res.json();
}

async function facebookMetrics(postId: string, pageId: string | undefined, pages: MetaPage[]): Promise<Metrics | null> {
  const page = pages.find((p) => p.id === (pageId ?? postId.split('_')[0])) ?? (pages.length === 1 ? pages[0] : undefined);
  if (!page) return null;
  // Feed / photo posts: "pageid_postid". Videos: a video id.
  const post = await graph(
    `${postId}?fields=${encodeURIComponent('reactions.summary(true).limit(0),comments.summary(true).limit(0),shares,permalink_url')}`,
    page.access_token
  );
  if (!post.error) {
    return {
      likes: post.reactions?.summary?.total_count ?? 0,
      comments: post.comments?.summary?.total_count ?? 0,
      shares: post.shares?.count ?? 0,
      url: post.permalink_url,
      ...defined(await facebookReach(postId, page.access_token, false)),
    };
  }
  const video = await graph(
    `${postId}?fields=${encodeURIComponent('likes.summary(true).limit(0),comments.summary(true).limit(0),permalink_url')}`,
    page.access_token
  );
  if (video.error) return null;
  return {
    likes: video.likes?.summary?.total_count ?? 0,
    comments: video.comments?.summary?.total_count ?? 0,
    url: video.permalink_url ? `https://www.facebook.com${video.permalink_url}` : undefined,
    ...defined(await facebookReach(postId, page.access_token, true)),
  };
}

async function instagramMetrics(mediaId: string, token: string): Promise<Metrics | null> {
  const m = await graph(`${mediaId}?fields=like_count,comments_count,permalink`, token);
  if (m.error) return null;
  return { likes: m.like_count ?? 0, comments: m.comments_count ?? 0, url: m.permalink, ...defined(await instagramReach(mediaId, token)) };
}

/**
 * TikTok (video.list scope): views, likes, comments and shares of a published video. Only public
 * videos have a post id (private ones keep their publish id, "v_pub_…"); without the scope TikTok
 * answers scope_not_authorized and the post is skipped.
 */
async function tiktokMetrics(videoId: string, token: string): Promise<Metrics | null> {
  if (!/^\d+$/.test(videoId)) return null;
  const res = await fetch(
    'https://open.tiktokapis.com/v2/video/query/?fields=id,view_count,like_count,comment_count,share_count,share_url',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ filters: { video_ids: [videoId] } }),
    }
  );
  const body = await res.json();
  const v = body.data?.videos?.[0];
  if (body.error?.code && body.error.code !== 'ok') return null;
  if (!v) return null;
  return {
    likes: v.like_count ?? 0,
    comments: v.comment_count ?? 0,
    shares: v.share_count ?? 0,
    views: v.view_count ?? 0,
    url: v.share_url,
  };
}

/** https://developers.google.com/youtube/v3/docs/videos/list (1 quota unit) */
async function youtubeMetrics(videoId: string, token: string): Promise<Metrics | null> {
  const res = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${encodeURIComponent(videoId)}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const body = await res.json();
  const s = body.items?.[0]?.statistics;
  if (body.error || !s) return null;
  return {
    likes: Number(s.likeCount ?? 0),
    comments: Number(s.commentCount ?? 0),
    views: Number(s.viewCount ?? 0),
    url: `https://www.youtube.com/watch?v=${videoId}`,
  };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const cronSecret = Deno.env.get('CRON_SECRET');
    const fromCron = !!cronSecret && req.headers.get('x-cron-secret') === cronSecret;

    let ownerIds: string[] | null = null; // null = every workspace (cron)
    let minAgeMs = 3 * 3600_000;
    if (!fromCron) {
      const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
        global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      });
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return json({ error: 'Unauthorized' }, 401);
      const body = await req.json().catch(() => ({}));
      ownerIds = [await resolveWorkspace(admin, user.id, body.workspace_id)];
      minAgeMs = 10 * 60_000;
    }

    const since = new Date(Date.now() - WINDOW_DAYS * 86400_000).toISOString();
    let query = admin
      .from('platform_posts')
      .select('id, platform, account_id, platform_post_id, metadata, metrics_updated_at, posts!inner(user_id)')
      .eq('status', 'published')
      .in('platform', SUPPORTED)
      .not('platform_post_id', 'is', null)
      .gte('published_at', since)
      .limit(500);
    if (ownerIds) query = query.in('posts.user_id', ownerIds);
    const { data: rows, error } = await query;
    if (error) throw error;

    const due = (rows ?? []).filter(
      (r: any) => !r.metrics_updated_at || Date.now() - new Date(r.metrics_updated_at).getTime() > minAgeMs
    );

    // One Meta account per workspace: load its token and Pages once.
    const byOwner = new Map<string, any[]>();
    for (const r of due) {
      const owner = (r as any).posts.user_id;
      byOwner.set(owner, [...(byOwner.get(owner) ?? []), r]);
    }

    let updated = 0;
    let skipped = 0;
    for (const [owner, list] of byOwner) {
      const { data: accounts } = await admin
        .from('social_accounts')
        .select('id, platform, access_token, refresh_token, token_expires_at, platform_user_id, username, avatar_url, platform_settings')
        .eq('user_id', owner)
        .eq('connected', true)
        // Reminder channels have no API access
        .neq('connection_mode', 'reminder')
        .in('platform', SUPPORTED);
      // The channel's own account, else the first account of that network (older posts)
      const accountFor = (r: any) =>
        accounts?.find((a: any) => a.id === r.account_id) ??
        (r.account_id ? undefined : accounts?.find((a: any) => a.platform === r.platform));
      const pagesByAccount = new Map<string, MetaPage[]>();

      for (const r of list as any[]) {
        const account = accountFor(r);
        const token = account?.access_token as string | undefined;
        if (!token) {
          skipped++;
          continue;
        }
        let metrics: Metrics | null = null;
        try {
          if (r.platform === 'facebook') {
            if (!pagesByAccount.has(account.id)) pagesByAccount.set(account.id, await pagesFor(account).catch(() => []));
            metrics = await facebookMetrics(r.platform_post_id, r.metadata?.page_id, pagesByAccount.get(account.id)!);
          } else if (r.platform === 'tiktok') {
            // Private ("Only me") posts keep their publish_id: TikTok only gives the video id once
            // the video is public, so look it up again and save it.
            if (!/^\d+$/.test(r.platform_post_id)) {
              const st = await fetchTikTokPublishStatus(token, r.platform_post_id).catch(() => null);
              if (st?.state === 'complete' && st.postId) {
                r.platform_post_id = st.postId;
                await admin.from('platform_posts').update({ platform_post_id: st.postId }).eq('id', r.id);
              }
            }
            metrics = await tiktokMetrics(r.platform_post_id, token);
          } else if (r.platform === 'youtube') {
            metrics = await youtubeMetrics(r.platform_post_id, await freshGoogleToken(admin, account));
          } else {
            metrics = await instagramMetrics(r.platform_post_id, token);
          }
        } catch (e) {
          console.error('metrics', r.platform, (e as Error).message);
        }
        if (!metrics) {
          skipped++;
          continue;
        }
        await admin
          .from('platform_posts')
          .update({ metrics, metrics_updated_at: new Date().toISOString() })
          .eq('id', r.id);
        updated++;
      }
    }

    if (fromCron) {
      // YouTube statistics not refreshed for 30 days (video deleted, channel disconnected, older than the window)
      await admin
        .from('platform_posts')
        .update({ metrics: null, metrics_updated_at: null })
        .eq('platform', 'youtube')
        .lt('metrics_updated_at', new Date(Date.now() - 30 * 86400_000).toISOString());
    }

    return json({ updated, skipped });
  } catch (err) {
    return json({ error: (err as Error).message }, 400);
  }
});
