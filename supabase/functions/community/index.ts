// Community inbox: read the comments on published Facebook / Instagram / YouTube posts and reply to them.
// - { action: 'list', ids: string[] }: comments of these platform_posts rows (at most 20)
// - { action: 'reply', id, comment_id, message }: reply to a comment (editors and above)
// Permissions: pages_read_engagement + pages_read_user_content + pages_manage_engagement (Facebook),
// instagram_manage_comments (Instagram). Without them Meta answers with a permission error,
// returned as { error: 'permission' } so the app can ask to reconnect.
// YouTube: read only. With OAuth the comments API needs the youtube.force-ssl scope, even to read,
// so comments are read with an API key (YOUTUBE_API_KEY, public data: public and unlisted videos).
// Replying would need youtube.force-ssl.
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { GRAPH, pagesFor } from '../_shared/meta.ts';
import { PUBLISHERS, canAccessWorkspace, requireRole, resolveWorkspace } from '../_shared/workspace.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const SUPPORTED = ['facebook', 'instagram', 'youtube'];
const MAX_POSTS = 20;

export interface Comment {
  id: string;
  text: string;
  author: string;
  avatar?: string;
  created_at: string;
  likes?: number;
  /** Written by the Page / Instagram account / YouTube channel itself */
  own?: boolean;
  /** The comment on the network (YouTube: to reply there) */
  url?: string;
  replies: Comment[];
}

class MetaError extends Error {
  constructor(message: string, public code?: number) {
    super(message);
  }
}

// deno-lint-ignore no-explicit-any
async function graph(path: string, token: string, init?: RequestInit): Promise<any> {
  const sep = path.includes('?') ? '&' : '?';
  const res = await fetch(`${GRAPH}/${path}${sep}access_token=${encodeURIComponent(token)}`, init);
  const body = await res.json();
  if (body.error) throw new MetaError(body.error.message, body.error.code);
  return body;
}

// deno-lint-ignore no-explicit-any
async function youtube(path: string, key: string): Promise<any> {
  const res = await fetch(`https://www.googleapis.com/youtube/v3/${path}&key=${encodeURIComponent(key)}`);
  const body = await res.json();
  if (body.error) {
    const reason = body.error.errors?.[0]?.reason ?? '';
    // Same codes as Meta's, so isPermissionError / isDeleted handle both
    const code = reason === 'videoNotFound' ? 100 : res.status;
    throw new MetaError(reason === 'videoNotFound' ? 'Video does not exist' : body.error.message, code);
  }
  return body;
}

/** Meta's "permission missing" errors: (#10) / (#200) / (#3) / OAuth (190 is an expired token). */
const isPermissionError = (e: unknown) => e instanceof MetaError && [3, 10, 190, 200].includes(e.code ?? 0);
/** (#100) "Object ... does not exist": the post was deleted on Facebook / Instagram. */
const isDeleted = (e: unknown) => e instanceof MetaError && e.code === 100 && /does not exist/i.test(e.message);

// deno-lint-ignore no-explicit-any
type Row = any;

/** Facebook: the Page token that owns the post (posts are "pageid_postid", videos a video id). */
async function facebookToken(account: Row, row: Row): Promise<{ token: string; pageId: string }> {
  const pages = await pagesFor(account);
  const pageId = row.metadata?.page_id ?? String(row.platform_post_id).split('_')[0];
  const page = pages.find((p) => p.id === pageId) ?? (pages.length === 1 ? pages[0] : undefined);
  if (!page) throw new Error('Page not found');
  return { token: page.access_token, pageId: page.id };
}

// deno-lint-ignore no-explicit-any
function fbComment(c: any, pageId: string): Comment {
  return {
    id: c.id,
    text: c.message ?? '',
    author: c.from?.name ?? '',
    avatar: c.from?.picture?.data?.url,
    created_at: c.created_time,
    likes: c.like_count,
    own: c.from?.id === pageId,
    // deno-lint-ignore no-explicit-any
    replies: (c.comments?.data ?? []).map((r: any) => fbComment(r, pageId)),
  };
}

// deno-lint-ignore no-explicit-any
function igComment(c: any, igId: string): Comment {
  return {
    id: c.id,
    text: c.text ?? '',
    author: c.username ?? c.from?.username ?? '',
    created_at: c.timestamp,
    likes: c.like_count,
    own: c.from?.id === igId,
    // deno-lint-ignore no-explicit-any
    replies: (c.replies?.data ?? []).map((r: any) => igComment(r, igId)).reverse(),
  };
}

// deno-lint-ignore no-explicit-any
function ytComment(id: string, c: any, channelId: string, url: string): Comment {
  return {
    id,
    text: c.textOriginal ?? c.textDisplay ?? '',
    author: c.authorDisplayName ?? '',
    avatar: c.authorProfileImageUrl,
    created_at: c.publishedAt,
    likes: c.likeCount,
    own: !!channelId && c.authorChannelId?.value === channelId,
    url,
    replies: [],
  };
}

// deno-lint-ignore no-explicit-any
async function listComments(_admin: any, account: Row, row: Row): Promise<Comment[]> {
  if (row.platform === 'youtube') {
    const key = Deno.env.get('YOUTUBE_API_KEY');
    if (!key) throw new Error('YOUTUBE_API_KEY is not set');
    const videoId = String(row.platform_post_id);
    let body;
    try {
      body = await youtube(`commentThreads?part=snippet,replies&videoId=${encodeURIComponent(videoId)}&maxResults=50&order=time&textFormat=plainText`, key);
    } catch (e) {
      // Comments turned off, or a private video (nobody else can comment on it)
      if ((e as MetaError).code === 403) return [];
      throw e;
    }
    // deno-lint-ignore no-explicit-any
    return (body.items ?? []).map((t: any) => {
      const watch = `https://www.youtube.com/watch?v=${videoId}&lc=${t.id}`;
      const top = ytComment(t.id, t.snippet?.topLevelComment?.snippet ?? {}, account.platform_user_id, watch);
      // deno-lint-ignore no-explicit-any
      top.replies = (t.replies?.comments ?? []).map((r: any) => ytComment(r.id, r.snippet ?? {}, account.platform_user_id, watch));
      top.replies.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
      return top;
    });
  }
  if (row.platform === 'facebook') {
    const { token, pageId } = await facebookToken(account, row);
    const fields = 'id,message,created_time,like_count,from{id,name,picture},comments.limit(25){id,message,created_time,like_count,from{id,name,picture}}';
    const body = await graph(`${row.platform_post_id}/comments?fields=${encodeURIComponent(fields)}&order=reverse_chronological&filter=toplevel&limit=50`, token);
    // deno-lint-ignore no-explicit-any
    return (body.data ?? []).map((c: any) => fbComment(c, pageId));
  }
  const fields = 'id,text,username,timestamp,like_count,from{id,username},replies{id,text,username,timestamp,like_count,from{id,username}}';
  const body = await graph(`${row.platform_post_id}/comments?fields=${encodeURIComponent(fields)}&limit=50`, account.access_token);
  // Instagram returns the newest first
  // deno-lint-ignore no-explicit-any
  return (body.data ?? []).map((c: any) => igComment(c, account.platform_user_id));
}

async function reply(account: Row, row: Row, commentId: string, message: string): Promise<string> {
  if (row.platform === 'facebook') {
    const { token } = await facebookToken(account, row);
    const body = await graph(`${commentId}/comments`, token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ message }),
    });
    return body.id;
  }
  const body = await graph(`${commentId}/replies`, account.access_token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ message }),
  });
  return body.id;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return json({ error: 'Unauthorized' }, 401);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const body = await req.json().catch(() => ({}));
    const ownerId = await resolveWorkspace(admin, user.id, body.workspace_id);
    if (!(await canAccessWorkspace(admin, user.id, ownerId))) return json({ error: 'Forbidden' }, 403);

    const ids: string[] = (body.action === 'reply' ? [body.id] : Array.isArray(body.ids) ? body.ids : [])
      .filter((v: unknown) => typeof v === 'string')
      .slice(0, MAX_POSTS);
    if (ids.length === 0) return json({ error: 'No post' }, 400);

    // Only published Facebook / Instagram posts of this workspace
    const { data: rows, error } = await admin
      .from('platform_posts')
      .select('id, platform, account_id, platform_post_id, metadata, posts!inner(user_id)')
      .in('id', ids)
      .eq('posts.user_id', ownerId)
      .eq('status', 'published')
      .in('platform', SUPPORTED)
      .not('platform_post_id', 'is', null);
    if (error) throw error;

    const { data: accounts } = await admin
      .from('social_accounts')
      .select('id, platform, access_token, refresh_token, token_expires_at, platform_user_id, username, avatar_url, platform_settings')
      .eq('user_id', ownerId)
      .eq('connected', true)
      // Reminder channels have no API access
      .neq('connection_mode', 'reminder')
      .in('platform', SUPPORTED);
    // The post's own channel; posts made before Pages / Instagram accounts became separate
    // channels point to an account that no longer exists: use a channel of the same network.
    const accountFor = (r: Row) =>
      accounts?.find((a: Row) => a.id === r.account_id) ?? accounts?.find((a: Row) => a.platform === r.platform);

    if (body.action === 'reply') {
      await requireRole(admin, user.id, ownerId, PUBLISHERS);
      const row = rows?.[0];
      const message = String(body.message ?? '').trim();
      if (!row) return json({ error: 'Post not found' }, 404);
      if (row.platform === 'youtube') return json({ error: 'Reply to YouTube comments on YouTube.' }, 400);
      if (!message || typeof body.comment_id !== 'string') return json({ error: 'Empty reply' }, 400);
      if (message.length > 2000) return json({ error: 'Reply too long' }, 400);
      const account = accountFor(row);
      if (!account?.access_token) return json({ error: 'disconnected' }, 409);
      try {
        return json({ id: await reply(account, row, body.comment_id, message) });
      } catch (e) {
        if (isPermissionError(e)) return json({ error: 'permission' }, 403);
        throw e;
      }
    }

    // list
    const result: Record<string, { comments?: Comment[]; error?: string; detail?: string }> = {};
    await Promise.all(
      (rows ?? []).map(async (row: Row) => {
        const account = accountFor(row);
        if (!account?.access_token) {
          result[row.id] = { error: 'disconnected' };
          return;
        }
        try {
          result[row.id] = { comments: await listComments(admin, account, row) };
        } catch (e) {
          console.error('comments', row.platform, (e as Error).message);
          // detail: Meta's own message, to diagnose (never contains tokens)
          result[row.id] = { error: isDeleted(e) ? 'deleted' : isPermissionError(e) ? 'permission' : 'failed', detail: (e as Error).message };
        }
      })
    );
    return json({ posts: result });
  } catch (err) {
    return json({ error: (err as Error).message }, 400);
  }
});
