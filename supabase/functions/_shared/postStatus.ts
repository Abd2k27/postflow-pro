// deno-lint-ignore no-explicit-any
type Admin = any;

/**
 * Sets a post's overall status from all its channels. Channels still processing (TikTok) or waiting
 * for the user to publish them by hand (reminders) keep the post 'publishing' (or 'partial' if one failed).
 */
export async function rollupPostStatus(admin: Admin, postId: string): Promise<string> {
  const { data: rows } = await admin.from('platform_posts').select('status').eq('post_id', postId);
  const statuses: string[] = (rows ?? []).map((r: { status: string }) => r.status);
  const ok = statuses.filter((s) => s === 'published').length;
  const failed = statuses.filter((s) => s === 'failed').length;
  const inFlight = statuses.length - ok - failed;
  const finalStatus = inFlight > 0
    ? (failed > 0 ? 'partial' : 'publishing')
    : ok === statuses.length ? 'published' : ok === 0 ? 'failed' : 'partial';
  await admin.from('posts').update({ status: finalStatus }).eq('id', postId);
  return finalStatus;
}
