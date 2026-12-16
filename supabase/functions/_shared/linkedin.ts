// LinkedIn API helpers: member profiles and company Pages.
//
// Two LinkedIn apps, because LinkedIn grants them separately:
// - "profile": Sign In with LinkedIn (OpenID Connect) + Share on LinkedIn, self-serve.
//   Secrets LINKEDIN_CLIENT_ID / LINKEDIN_CLIENT_SECRET.
// - "pages": Community Management API (reviewed), to post as a company Page.
//   Secrets LINKEDIN_PAGES_CLIENT_ID / LINKEDIN_PAGES_CLIENT_SECRET. Optional: without
//   them, only profiles can be connected.

export const LI_API = 'https://api.linkedin.com';
/** Versioned REST API (YYYYMM). Each version is supported about a year: bump it yearly. */
const LI_VERSION = Deno.env.get('LINKEDIN_VERSION') ?? '202610';

export type LinkedInApp = 'profile' | 'pages';

export const LINKEDIN_SCOPES: Record<LinkedInApp, string> = {
  profile: 'openid profile w_member_social',
  pages: 'r_organization_admin w_organization_social',
};

export function linkedinCredentials(app: LinkedInApp) {
  const id = Deno.env.get(app === 'pages' ? 'LINKEDIN_PAGES_CLIENT_ID' : 'LINKEDIN_CLIENT_ID');
  const secret = Deno.env.get(app === 'pages' ? 'LINKEDIN_PAGES_CLIENT_SECRET' : 'LINKEDIN_CLIENT_SECRET');
  if (!id || !secret) {
    throw new Error(app === 'pages' ? 'Posting to LinkedIn Pages is not available yet.' : 'LinkedIn is not available yet.');
  }
  return { id, secret };
}

export const linkedinProfileEnabled = () =>
  Boolean(Deno.env.get('LINKEDIN_CLIENT_ID') && Deno.env.get('LINKEDIN_CLIENT_SECRET'));

export const linkedinPagesEnabled = () =>
  Boolean(Deno.env.get('LINKEDIN_PAGES_CLIENT_ID') && Deno.env.get('LINKEDIN_PAGES_CLIENT_SECRET'));

function headers(token: string, json = true): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    'LinkedIn-Version': LI_VERSION,
    'X-Restli-Protocol-Version': '2.0.0',
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  };
}

async function liError(res: Response, fallback: string): Promise<Error> {
  const body = await res.json().catch(() => ({}));
  return new Error(body.message || body.error_description || `${fallback} (${res.status})`);
}

export async function linkedinTokens(app: LinkedInApp, params: Record<string, string>) {
  const { id, secret } = linkedinCredentials(app);
  const res = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...params, client_id: id, client_secret: secret }),
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error_description || data.error || 'LinkedIn sign-in failed');
  return data as { access_token: string; expires_in: number; refresh_token?: string; refresh_token_expires_in?: number };
}

/** The signed-in member (OpenID Connect). */
export async function linkedinMember(token: string) {
  const res = await fetch(`${LI_API}/v2/userinfo`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw await liError(res, 'Could not read your LinkedIn profile');
  const me = await res.json();
  return { id: me.sub as string, name: (me.name as string) ?? '', picture: (me.picture as string) ?? '' };
}

const PAGE_ROLES = ['ADMINISTRATOR', 'CONTENT_ADMINISTRATOR', 'DIRECT_SPONSORED_CONTENT_POSTER'];

/** Company Pages the member can post to. */
export async function linkedinPages(token: string) {
  const res = await fetch(`${LI_API}/rest/organizationAcls?q=roleAssignee&state=APPROVED&count=100`, { headers: headers(token, false) });
  if (!res.ok) throw await liError(res, 'Could not list your LinkedIn Pages');
  const body = await res.json();
  const urns: string[] = [
    ...new Set<string>(
      (body.elements ?? [])
        .filter((e: { role?: string }) => PAGE_ROLES.includes(e.role ?? ''))
        .map((e: { organization?: string; organizationTarget?: string }) => e.organization ?? e.organizationTarget)
        .filter(Boolean)
    ),
  ];
  return Promise.all(
    urns.map(async (urn) => {
      const id = urn.split(':').pop()!;
      const r = await fetch(`${LI_API}/rest/organizations/${id}`, { headers: headers(token, false) });
      const org = r.ok ? await r.json() : {};
      return { urn, id, name: (org.localizedName as string) || `Page ${id}` };
    })
  );
}

/**
 * LinkedIn "little text": reserved characters must be escaped or the text is cut.
 * Hashtags become real hashtags.
 */
export function linkedinCommentary(text: string): string {
  const escaped = text.replace(/[\\|{}@[\]()<>#*_~]/g, (c) => `\\${c}`);
  return escaped.replace(/\\#([\p{L}\p{N}_]+)/gu, (_m, tag) => `{hashtag|\\#|${tag}}`);
}

async function uploadImage(token: string, owner: string, bytes: Uint8Array): Promise<string> {
  const init = await fetch(`${LI_API}/rest/images?action=initializeUpload`, {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({ initializeUploadRequest: { owner } }),
  });
  if (!init.ok) throw await liError(init, 'LinkedIn image upload failed');
  const { value } = await init.json();
  const put = await fetch(value.uploadUrl, { method: 'PUT', headers: { Authorization: `Bearer ${token}` }, body: bytes });
  if (!put.ok) throw new Error(`LinkedIn image upload failed (${put.status})`);
  return value.image as string;
}

async function uploadVideo(token: string, owner: string, bytes: Uint8Array): Promise<string> {
  const init = await fetch(`${LI_API}/rest/videos?action=initializeUpload`, {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({
      initializeUploadRequest: { owner, fileSizeBytes: bytes.byteLength, uploadCaptions: false, uploadThumbnail: false },
    }),
  });
  if (!init.ok) throw await liError(init, 'LinkedIn video upload failed');
  const { value } = await init.json();
  // The video is sent in parts (4 MB each); LinkedIn returns an ETag per part.
  const partIds: string[] = [];
  for (const part of value.uploadInstructions as { uploadUrl: string; firstByte: number; lastByte: number }[]) {
    const res = await fetch(part.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: bytes.slice(part.firstByte, part.lastByte + 1),
    });
    if (!res.ok) throw new Error(`LinkedIn video upload failed (${res.status})`);
    partIds.push(res.headers.get('etag') ?? '');
  }
  const fin = await fetch(`${LI_API}/rest/videos?action=finalizeUpload`, {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({ finalizeUploadRequest: { video: value.video, uploadToken: value.uploadToken ?? '', uploadedPartIds: partIds } }),
  });
  if (!fin.ok) throw await liError(fin, 'LinkedIn video upload failed');

  // Wait a little for processing; the post can still be created while it finishes.
  for (let i = 0; i < 10; i++) {
    const r = await fetch(`${LI_API}/rest/videos/${encodeURIComponent(value.video)}`, { headers: headers(token, false) });
    const status = r.ok ? (await r.json()).status : undefined;
    if (status === 'AVAILABLE') break;
    if (status === 'PROCESSING_FAILED') throw new Error('LinkedIn could not process the video');
    await new Promise((res) => setTimeout(res, 3000));
  }
  return value.video as string;
}

export interface LinkedInMedia {
  type: 'image' | 'video';
  bytes: Uint8Array;
}

/** Publishes a post as a member or a Page. Returns the post URN. */
export async function publishLinkedInPost(
  token: string,
  author: string,
  text: string,
  media: LinkedInMedia[],
  title?: string
): Promise<string> {
  let content: Record<string, unknown> | undefined;
  const video = media.find((m) => m.type === 'video');
  if (video) {
    content = { media: { id: await uploadVideo(token, author, video.bytes), ...(title ? { title } : {}) } };
  } else if (media.length === 1) {
    content = { media: { id: await uploadImage(token, author, media[0].bytes) } };
  } else if (media.length > 1) {
    const ids: string[] = [];
    for (const m of media.slice(0, 20)) ids.push(await uploadImage(token, author, m.bytes));
    content = { multiImage: { images: ids.map((id) => ({ id })) } };
  }

  const res = await fetch(`${LI_API}/rest/posts`, {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({
      author,
      commentary: linkedinCommentary(text),
      visibility: 'PUBLIC',
      distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
      lifecycleState: 'PUBLISHED',
      isReshareDisabledByAuthor: false,
      ...(content ? { content } : {}),
    }),
  });
  if (!res.ok) throw await liError(res, 'LinkedIn post failed');
  return res.headers.get('x-restli-id') ?? res.headers.get('x-linkedin-id') ?? '';
}
