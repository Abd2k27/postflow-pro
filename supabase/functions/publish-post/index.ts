import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { GRAPH, isMetaChannel, pagesFor } from '../_shared/meta.ts';
import { findAccount } from '../_shared/accounts.ts';
import { publishLinkedInPost, type LinkedInMedia } from '../_shared/linkedin.ts';
import { fetchTikTokPublishStatus, tiktokError } from '../_shared/tiktok.ts';
import { PUBLISHERS, workspaceRole } from '../_shared/workspace.ts';
import { freshGoogleToken } from '../_shared/google.ts';
import { sendPush, workspacePublishers } from '../_shared/push.ts';
import { rollupPostStatus } from '../_shared/postStatus.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabaseAdmin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  // Callers: the frontend (user JWT) or other edge functions / cron (service key).
  // verify_jwt is off for this function (see config.toml): the new sb_secret_ keys are not JWTs
  // and supabase-js sends them in the `apikey` header only, so auth is checked here.
  // A user may only publish their own posts.
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const isServiceCall = req.headers.get('apikey') === serviceKey || token === serviceKey;
  let callerId: string | null = null;
  if (!isServiceCall) {
    const { data: { user } } = await supabaseAdmin.auth.getUser(token);
    if (!user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    callerId = user.id;
  }

  try {
    const { post_id } = await req.json();
    if (!post_id) throw new Error('Missing post_id');

    // Get the post with platform_posts and media
    const { data: post, error: postError } = await supabaseAdmin
      .from('posts')
      .select('*, platform_posts(*), media:media_assets(*)')
      .eq('id', post_id)
      .single();
    if (postError || !post) throw new Error('Post not found');
    // Carousel: the other media, in the order the user chose
    post.extra_media = [];
    if (post.extra_media_ids?.length) {
      const { data: extras } = await supabaseAdmin.from('media_assets').select('*').in('id', post.extra_media_ids);
      post.extra_media = post.extra_media_ids.map((id: string) => (extras ?? []).find((m: any) => m.id === id)).filter(Boolean);
    }
    if (callerId) {
      const role = await workspaceRole(supabaseAdmin, callerId, post.user_id);
      if (!role) throw new Error('Post not found');
      if (!PUBLISHERS.includes(role)) throw new Error('Your role in this workspace does not allow this action');
    }
    // Drafts and posts waiting for approval never go out, whoever calls (cron, retry, client).
    if (post.status === 'draft' || post.status === 'pending_approval') throw new Error('This post is not ready to publish');

    // Update post status to publishing
    await supabaseAdmin.from('posts').update({ status: 'publishing' }).eq('id', post_id);

    // Only channels still to send: never publish twice a channel that already went out
    // (a retry re-runs this function for the whole post).
    const autoPlatformPosts = (post.platform_posts ?? []).filter(
      (pp: any) => pp.status === 'pending' || pp.status === 'failed'
    );

    // Publish to each auto platform in parallel
    const results = await Promise.allSettled(
      autoPlatformPosts.map(async (pp: any) => {
        // Each channel targets one account (several accounts per network are allowed)
        const account = await findAccount(supabaseAdmin, post.user_id, pp.platform, pp.account_id);
        if (!account) {
          const message = pp.account_id
            ? 'This account is no longer connected. Reconnect it, then retry.'
            : `No connected account for ${pp.platform}`;
          await supabaseAdmin.from('platform_posts').update({ status: 'failed', error_message: message }).eq('id', pp.id);
          return { platform: pp.platform, success: false, error: message };
        }
        // Reminder channels (no API access, e.g. an Instagram personal account): the team publishes
        // it by hand from the "To publish" page, then confirms it.
        if (account.connection_mode === 'reminder') {
          await supabaseAdmin
            .from('platform_posts')
            .update({ status: 'awaiting_confirmation', error_message: null })
            .eq('id', pp.id);
          return { platform: pp.platform, success: true, reminder: true, username: account.username as string | null };
        }
        // The publishers read this channel's own settings and text
        const channelPost = { ...post, platform_posts: [pp] };

        // Mark as publishing
        await supabaseAdmin
          .from('platform_posts')
          .update({ status: 'publishing' })
          .eq('id', pp.id);

        let platformPostId: string | null = null;
        // TikTok processes videos asynchronously: the post may still be processing
        let stillProcessing = false;
        // TikTok draft: sent to the creator's inbox, they finish it in the app
        let inTikTokInbox = false;

        try {
          if (pp.platform === 'twitter') {
            platformPostId = await publishToTwitter(channelPost, account);
          } else if (pp.platform === 'instagram') {
            platformPostId = await publishToInstagram(channelPost, account, supabaseAdmin);
          } else if (pp.platform === 'facebook') {
            platformPostId = await publishToFacebook(channelPost, account, supabaseAdmin);
          } else if (pp.platform === 'tiktok') {
            const tiktok = await publishToTikTok(channelPost, account, supabaseAdmin);
            platformPostId = tiktok.id;
            stillProcessing = tiktok.processing;
            inTikTokInbox = !!tiktok.inbox;
          } else if (pp.platform === 'youtube') {
            platformPostId = await publishToYouTube(channelPost, account, supabaseAdmin);
          } else if (pp.platform === 'linkedin') {
            platformPostId = await publishToLinkedIn(channelPost, account, supabaseAdmin);
          }

          if (inTikTokInbox) {
            // Waits on the "To publish" page until the creator posts it from TikTok
            await supabaseAdmin
              .from('platform_posts')
              .update({ status: 'awaiting_confirmation', platform_post_id: platformPostId, error_message: null })
              .eq('id', pp.id);
            return { platform: pp.platform, success: true, tiktokDraft: true, username: account.username as string | null };
          }

          await supabaseAdmin
            .from('platform_posts')
            .update({
              status: stillProcessing ? 'publishing' : 'published',
              platform_post_id: platformPostId,
              published_at: stillProcessing ? null : new Date().toISOString(),
              error_message: null,
            })
            .eq('id', pp.id);

          return { platform: pp.platform, success: true, processing: stillProcessing };
        } catch (err) {
          await supabaseAdmin
            .from('platform_posts')
            .update({
              status: 'failed',
              error_message: err.message,
            })
            .eq('id', pp.id);

          return { platform: pp.platform, success: false, error: err.message };
        }
      })
    );

    // Determine overall post status (only for auto platforms)
    const outcomes = results.map((r) =>
      r.status === 'fulfilled' ? r.value : { success: false }
    );

    // Overall status from every channel of the post, including ones sent earlier.
    // TikTok may still be processing: tiktok-post-status finalizes the post later.
    // Reminder channels keep the post in the queue until someone confirms they published it.
    const finalStatus = await rollupPostStatus(supabaseAdmin, post_id);

    // Reminders: one notification on the phones of everyone who may publish in this workspace
    const reminders = outcomes.filter((o: any) => o.reminder);
    if (reminders.length) {
      const names = reminders.map((o: any) => (o.username ? `${PLATFORM_LABELS[o.platform] ?? o.platform} @${String(o.username).replace(/^@/, '')}` : PLATFORM_LABELS[o.platform] ?? o.platform));
      const snippet = String(post.caption ?? '').replace(/\s+/g, ' ').slice(0, 90);
      try {
        await sendPush(supabaseAdmin, await workspacePublishers(supabaseAdmin, post.user_id), (lang) => ({
          title: lang === 'fr' ? `⏰ À publier : ${names.join(', ')}` : `⏰ Time to post: ${names.join(', ')}`,
          body: snippet || (lang === 'fr' ? 'Ton post est prêt. Appuie pour le publier.' : 'Your post is ready. Tap to publish it.'),
          url: `/publish/${post_id}`,
          tag: `post-${post_id}`,
        }));
      } catch (err) {
        console.error('reminder push failed', err);
      }
    }

    // TikTok drafts: the post is in the creator's TikTok inbox, waiting for a song and a tap on Post
    const drafts = outcomes.filter((o: any) => o.tiktokDraft);
    if (drafts.length) {
      const names = drafts.map((o: any) => (o.username ? `@${String(o.username).replace(/^@/, '')}` : 'TikTok'));
      try {
        await sendPush(supabaseAdmin, await workspacePublishers(supabaseAdmin, post.user_id), (lang) => ({
          title: lang === 'fr' ? `🎵 Brouillon TikTok prêt : ${names.join(', ')}` : `🎵 TikTok draft ready: ${names.join(', ')}`,
          body: lang === 'fr'
            ? 'Ouvre TikTok (boîte de réception), choisis ta musique et publie.'
            : 'Open TikTok (inbox), pick your song and post it.',
          url: `/publish/${post_id}`,
          tag: `post-${post_id}-tiktok`,
        }));
      } catch (err) {
        console.error('tiktok draft push failed', err);
      }
    }

    return new Response(JSON.stringify({ status: finalStatus, results: outcomes }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

const PLATFORM_LABELS: Record<string, string> = {
  instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', twitter: 'X', youtube: 'YouTube', linkedin: 'LinkedIn',
};

async function publishToTwitter(post: any, account: any): Promise<string> {
  const caption = textFor(post, 'twitter');

  // Get metadata
  const platformPost = post.platform_posts.find((pp: any) => pp.platform === 'twitter');
  const metadata = platformPost?.metadata || {};

  const body: any = { text: caption };
  if (metadata.reply_settings) {
    body.reply_settings = metadata.reply_settings;
  }

  const res = await fetch('https://api.twitter.com/2/tweets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${account.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || data.title || 'Twitter API error');
  return data.data.id;
}

async function publishToLinkedIn(post: any, account: any, supabaseAdmin: any): Promise<string> {
  const settings = account.platform_settings ?? {};
  const author = settings.urn ?? `urn:li:person:${account.platform_user_id}`;
  // One video, or up to 20 images
  const items = allMedia(post);
  const video = items.find((m) => m.type === 'video');
  const chosen = video ? [video] : items.filter((m) => m.type !== 'video').slice(0, 20);
  const media: LinkedInMedia[] = [];
  for (const m of chosen) {
    const { data, error } = await supabaseAdmin.storage.from('media').download(m.storage_path);
    if (error || !data) throw new Error('Failed to read the media file');
    media.push({ type: m.type === 'video' ? 'video' : 'image', bytes: new Uint8Array(await data.arrayBuffer()) });
  }
  const text = textFor(post, 'linkedin');
  if (!text && media.length === 0) throw new Error('LinkedIn posts need text, an image or a video');
  return publishLinkedInPost(account.access_token, author, text, media, metadataFor(post, 'linkedin').title);
}

async function signedMediaUrl(supabaseAdmin: any, storagePath: string): Promise<string> {
  // Signed URL valid for 1 hour (Meta downloads the file at publish time)
  const { data, error } = await supabaseAdmin.storage.from('media').createSignedUrl(storagePath, 3600);
  if (error || !data?.signedUrl) throw new Error('Failed to generate a URL for the media file');
  return data.signedUrl;
}

function metadataFor(post: any, platform: string): any {
  return post.platform_posts.find((pp: any) => pp.platform === platform)?.metadata || {};
}

/** Text for one channel: its own text if the user wrote one, else the main caption; hashtags appended. */
function textFor(post: any, platform: string): string {
  const custom = metadataFor(post, platform).custom_caption;
  const base = typeof custom === 'string' && custom.trim() ? custom : post.caption;
  return `${base}\n\n${(post.hashtags ?? []).join(' ')}`.trim();
}

/** All media of the post: the cover first, then the carousel items. */
function allMedia(post: any): any[] {
  return [post.media, ...(post.extra_media ?? [])].filter((m) => m?.storage_path);
}

async function waitForIgContainer(id: string, token: string, isVideo: boolean) {
  let status = isVideo ? 'IN_PROGRESS' : 'FINISHED';
  for (let attempts = 0; status !== 'FINISHED' && attempts < 40; attempts++) {
    await new Promise((r) => setTimeout(r, 3000));
    const statusRes = await fetch(`${GRAPH}/${id}?fields=status_code&access_token=${token}`);
    status = (await statusRes.json()).status_code;
    if (status === 'ERROR' || status === 'EXPIRED') throw new Error('Video processing failed on Instagram');
  }
  if (status !== 'FINISHED') throw new Error('Instagram is still processing the video, please retry in a few minutes');
}

async function createIgContainer(igAccountId: string, params: Record<string, unknown>): Promise<string> {
  const res = await fetch(`${GRAPH}/${igAccountId}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data.id;
}

async function publishToInstagram(post: any, account: any, supabaseAdmin: any): Promise<string> {
  const caption = textFor(post, 'instagram');
  const items = allMedia(post);
  if (!items.length) throw new Error('Instagram requires an image or video');
  for (const m of items) {
    if (m.type !== 'video' && !/\.(jpe?g)$/i.test(m.storage_path)) {
      throw new Error('Instagram only supports JPEG images. Please upload a .jpg file.');
    }
  }

  // Instagram professional account chosen in the composer (or the only one available)
  const metadata = metadataFor(post, 'instagram');
  const igPages = (await pagesFor(account)).filter((p) => p.instagram);
  if (igPages.length === 0) throw new Error('No Instagram professional account linked to your Facebook Pages');
  const target = isMetaChannel(account)
    ? igPages[0]
    : metadata.ig_account_id
    ? igPages.find((p) => p.instagram!.id === metadata.ig_account_id)
    : igPages.length === 1 ? igPages[0] : undefined;
  if (!target) throw new Error('Please select the Instagram account to publish to');
  const igAccountId = target.instagram!.id;
  const token = account.access_token;
  const isStory = metadata.ig_format === 'story';

  let creationId: string;
  if (items.length > 1 && !isStory) {
    // Carousel: one container per item, then the carousel container
    const children: string[] = [];
    for (const m of items.slice(0, 10)) {
      const url = await signedMediaUrl(supabaseAdmin, m.storage_path);
      const isVideo = m.type === 'video';
      const id = await createIgContainer(igAccountId, {
        is_carousel_item: true,
        access_token: token,
        ...(isVideo ? { media_type: 'VIDEO', video_url: url } : { image_url: url }),
      });
      await waitForIgContainer(id, token, isVideo);
      children.push(id);
    }
    creationId = await createIgContainer(igAccountId, { media_type: 'CAROUSEL', children, caption, access_token: token });
    await waitForIgContainer(creationId, token, false);
  } else {
    const m = items[0];
    const isVideo = m.type === 'video';
    const url = await signedMediaUrl(supabaseAdmin, m.storage_path);
    const params: Record<string, unknown> = { access_token: token };
    if (isStory) params.media_type = 'STORIES';
    else {
      params.caption = caption;
      if (isVideo) params.media_type = 'REELS';
    }
    if (isVideo) params.video_url = url;
    else params.image_url = url;
    creationId = await createIgContainer(igAccountId, params);
    await waitForIgContainer(creationId, token, isVideo);
  }

  const publishRes = await fetch(`${GRAPH}/${igAccountId}/media_publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ creation_id: creationId, access_token: token }),
  });
  const published = await publishRes.json();
  if (published.error) throw new Error(published.error.message);
  return published.id;
}

async function publishToFacebook(post: any, account: any, supabaseAdmin: any): Promise<string> {
  const message = textFor(post, 'facebook');

  // Page chosen in the composer (or the only one available)
  const metadata = metadataFor(post, 'facebook');
  const pages = await pagesFor(account);
  if (pages.length === 0) throw new Error('No Facebook Page found');
  const page = isMetaChannel(account)
    ? pages[0]
    : metadata.page_id
    ? pages.find((p) => p.id === metadata.page_id)
    : pages.length === 1 ? pages[0] : undefined;
  if (!page) throw new Error('Please select the Facebook Page to publish to');

  const mediaAsset = post.media;
  let endpoint = `${GRAPH}/${page.id}/feed`;
  const body: Record<string, unknown> = { access_token: page.access_token };
  const images = allMedia(post).filter((m) => m.type === 'image');

  if (images.length > 1) {
    // Album-style post: upload each photo unpublished, then attach them all to one feed post
    const attached: { media_fbid: string }[] = [];
    for (const m of images.slice(0, 10)) {
      const res = await fetch(`${GRAPH}/${page.id}/photos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: await signedMediaUrl(supabaseAdmin, m.storage_path), published: false, access_token: page.access_token }),
      });
      const photo = await res.json();
      if (photo.error) throw new Error(photo.error.message);
      attached.push({ media_fbid: photo.id });
    }
    body.message = message;
    body.attached_media = attached;
  } else if (mediaAsset?.storage_path) {
    const mediaUrl = await signedMediaUrl(supabaseAdmin, mediaAsset.storage_path);
    if (mediaAsset.type === 'video') {
      endpoint = `${GRAPH}/${page.id}/videos`;
      body.file_url = mediaUrl;
      body.description = message;
    } else {
      endpoint = `${GRAPH}/${page.id}/photos`;
      body.url = mediaUrl;
      body.caption = message;
    }
  } else {
    body.message = message;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data.post_id ?? data.id;
}

async function publishToTikTok(post: any, account: any, _supabaseAdmin: any): Promise<{ id: string; processing: boolean; inbox?: boolean }> {
  // TikTok Content Posting API: one video, or a photo post of 1 to 35 images.
  // Direct Post publishes it; draft mode (Upload) sends it to the creator's TikTok inbox, where they
  // pick a song (the API cannot choose one) and post it from the app.
  const items = allMedia(post);
  const video = items.find((m) => m.type === 'video');
  const photos = items.filter((m) => m.type === 'image');
  if (video && photos.length) throw new Error('TikTok posts hold either one video or images, not both');
  if (!video && !photos.length) throw new Error('TikTok requires a video or at least one image');

  const metadata = metadataFor(post, 'tiktok');
  const draft = metadata.post_mode === 'draft';
  // Direct Post: the user must pick the privacy level explicitly (TikTok guidelines: no default).
  // Drafts get their settings in the TikTok app.
  if (!draft && !metadata.privacy_level) throw new Error('Missing TikTok privacy level');

  // Commercial content disclosure (required for photo posts in Direct Post mode)
  const disclosure = {
    brand_organic_toggle: metadata.content_disclosure_info?.brand_organic === true,
    brand_content_toggle: metadata.content_disclosure_info?.brand_content === true,
  };

  // Media served from our verified domain (Netlify proxy to Supabase Storage, prefix verified in the TikTok dev portal)
  const proxyUrl = (m: any) => `${Deno.env.get('APP_URL')!}/media-proxy/${m.storage_path}`;

  let endpoint: string;
  let body: Record<string, unknown>;
  if (video && draft) {
    endpoint = 'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/';
    body = { source_info: { source: 'PULL_FROM_URL', video_url: proxyUrl(video) } };
  } else if (video) {
    endpoint = 'https://open.tiktokapis.com/v2/post/publish/video/init/';
    body = {
      post_info: {
        title: textFor(post, 'tiktok').substring(0, 2200),
        privacy_level: metadata.privacy_level,
        disable_comment: metadata.allow_comments !== true,
        disable_duet: metadata.allow_duet !== true,
        disable_stitch: metadata.allow_stitch !== true,
        ...(metadata.content_disclosure_info ? disclosure : {}),
      },
      source_info: { source: 'PULL_FROM_URL', video_url: proxyUrl(video) },
    };
  } else {
    const bad = photos.find((m) => !/\.(jpe?g|webp)$/i.test(m.storage_path));
    if (bad) throw new Error('TikTok photo posts only support JPEG and WebP images');
    endpoint = 'https://open.tiktokapis.com/v2/post/publish/content/init/';
    // TikTok counts UTF-16 units: title up to 90, description up to 4000
    const text = {
      title: String(metadata.title ?? '').trim().substring(0, 90),
      description: textFor(post, 'tiktok').substring(0, 4000),
    };
    body = {
      media_type: 'PHOTO',
      post_mode: draft ? 'MEDIA_UPLOAD' : 'DIRECT_POST',
      post_info: draft
        ? text
        : {
            ...text,
            privacy_level: metadata.privacy_level,
            disable_comment: metadata.allow_comments !== true,
            auto_add_music: metadata.auto_add_music === true,
            ...disclosure,
          },
      source_info: {
        source: 'PULL_FROM_URL',
        photo_images: photos.slice(0, 35).map(proxyUrl),
        photo_cover_index: 0,
      },
    };
  }

  const initRes = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${account.access_token}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify(body),
  });
  const initData = await initRes.json();
  const initError = tiktokError(initData);
  if (initError) throw new Error(`TikTok API error: ${initError}`);

  const publishId: string = initData.data?.publish_id;
  if (!publishId) throw new Error('TikTok did not return a publish_id');

  // Poll the status for ~1 minute; tiktok-post-status finishes tracking afterwards
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const st = await fetchTikTokPublishStatus(account.access_token, publishId);
    if (st.state === 'complete') return { id: st.postId ?? publishId, processing: false };
    if (st.state === 'inbox') return { id: publishId, processing: false, inbox: true };
    if (st.state === 'failed') throw new Error(`TikTok: ${st.reason}`);
  }
  return { id: publishId, processing: true };
}

async function publishToYouTube(post: any, account: any, supabaseAdmin: any): Promise<string> {
  if (!post.media?.storage_path || post.media?.type !== 'video') throw new Error('YouTube requires a video');

  // Get metadata
  const platformPost = post.platform_posts.find((pp: any) => pp.platform === 'youtube');
  const metadata = platformPost?.metadata || {};

  // Download video from Supabase Storage using admin client
  const { data: fileData, error: downloadError } = await supabaseAdmin.storage
    .from('media')
    .download(post.media.storage_path);
  if (downloadError || !fileData) throw new Error('Failed to download video from storage');
  const videoBlob = fileData;
  // Infer content type from file extension
  const ext = (post.media.storage_path ?? '').split('.').pop()?.toLowerCase();
  const mimeMap: Record<string, string> = {
    mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
  };
  const contentType = mimeMap[ext ?? ''] || 'video/mp4';

  // YouTube rejects "<" and ">" in titles and descriptions; titles are 100 characters max.
  const clean = (s: string) => s.replace(/[<>]/g, '');
  const text = textFor(post, 'youtube');
  const title = clean(String(metadata.title || text.split('\n')[0] || 'Video')).trim().slice(0, 100) || 'Video';
  const metadata_yt = {
    snippet: {
      title,
      description: clean(text).slice(0, 5000),
      categoryId: '22', // People & Blogs
    },
    status: {
      privacyStatus: metadata.privacy || 'public',
      selfDeclaredMadeForKids: metadata.madeForKids || false,
    },
  };

  const accessToken = await freshGoogleToken(supabaseAdmin, account);

  // Step 1: Initiate resumable upload
  const initRes = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(videoBlob.size),
        'X-Upload-Content-Type': contentType,
      },
      body: JSON.stringify(metadata_yt),
    }
  );

  if (!initRes.ok) {
    const err = await initRes.json();
    throw new Error(err.error?.message || 'Failed to initiate YouTube upload');
  }

  const uploadUrl = initRes.headers.get('Location');
  if (!uploadUrl) throw new Error('No upload URL returned by YouTube');

  // Step 2: Upload the video file
  const uploadRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(videoBlob.size),
    },
    body: videoBlob,
  });

  const data = await uploadRes.json();
  if (!uploadRes.ok || data.error) {
    throw new Error(data.error?.message || 'YouTube video upload failed');
  }

  return data.id ?? '';
}
