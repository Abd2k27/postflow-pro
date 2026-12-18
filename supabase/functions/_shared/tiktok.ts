// TikTok Content Posting API helpers

export type TikTokPublishState =
  | { state: 'processing' }
  /** Draft mode: TikTok delivered the post to the creator's inbox; they finish it in the app. */
  | { state: 'inbox' }
  | { state: 'complete'; postId: string | null }
  | { state: 'failed'; reason: string };

/** TikTok returns error.code === "ok" on success. */
export function tiktokError(body: any): string | null {
  const code = body?.error?.code;
  if (!code || code === 'ok') return null;
  if (code === 'unaudited_client_can_only_post_to_private_accounts') {
    return 'TikTok has not cleared PostFlow Pro for public posts yet (Direct Post audit pending). Choose "Only me" as the privacy level, then change the visibility in the TikTok app.';
  }
  if (code === 'url_ownership_unverified') {
    return 'TikTok refused the media link: its domain is not verified for PostFlow Pro yet. Please contact support.';
  }
  return `${body.error.message || 'TikTok API error'} (Code: ${code})`;
}

/** https://developers.tiktok.com/doc/content-posting-api-reference-get-video-status */
export async function fetchTikTokPublishStatus(accessToken: string, publishId: string): Promise<TikTokPublishState> {
  const res = await fetch('https://open.tiktokapis.com/v2/post/publish/status/fetch/', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify({ publish_id: publishId }),
  });
  // Post ids are 64-bit numbers: JSON.parse would round them, so read the id from the raw text.
  const raw = await res.text();
  const body = JSON.parse(raw);
  const err = tiktokError(body);
  if (err) throw new Error(err);

  const status = body.data?.status;
  if (status === 'PUBLISH_COMPLETE') {
    const m = raw.match(/"publicaly_available_post_id"\s*:\s*\[\s*"?(\d+)/);
    return { state: 'complete', postId: m ? m[1] : null };
  }
  if (status === 'FAILED') {
    const reason = body.data?.fail_reason;
    return { state: 'failed', reason: FAIL_REASONS[reason] ?? (reason || 'TikTok could not publish the post') };
  }
  if (status === 'SEND_TO_USER_INBOX') return { state: 'inbox' };
  // PROCESSING_UPLOAD, PROCESSING_DOWNLOAD (videos and photos pulled from our URL)
  return { state: 'processing' };
}

/** Readable messages for the fail_reason values photo posts add (videos and photos share the other ones). */
const FAIL_REASONS: Record<string, string> = {
  photo_pull_failed: 'the images could not be downloaded. Please retry.',
  picture_size_check_failed: 'an image is too large for TikTok (1080p and 20 MB at most per image).',
  file_format_check_failed: 'this file format is not accepted (photos must be JPEG or WebP).',
};
