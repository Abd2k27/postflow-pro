// Web push notifications (publish reminders). VAPID keys are Supabase secrets:
// VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT (a mailto: or https: contact).
import webpush from 'npm:web-push@3.6.7';
import { PUBLISHERS } from './workspace.ts';

// deno-lint-ignore no-explicit-any
type Admin = any;

export interface PushPayload {
  title: string;
  body: string;
  /** Path opened when the notification is tapped, e.g. /publish/<post id> */
  url: string;
  /** Notifications with the same tag replace each other */
  tag?: string;
}

export function vapidPublicKey(): string | null {
  return Deno.env.get('VAPID_PUBLIC_KEY') ?? null;
}

let configured = false;
function configure(): boolean {
  if (configured) return true;
  const pub = Deno.env.get('VAPID_PUBLIC_KEY');
  const priv = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!pub || !priv) return false;
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:contact@postflowpro.app', pub, priv);
  configured = true;
  return true;
}

/** Members of a workspace who may publish: the owner, admins and editors. */
export async function workspacePublishers(admin: Admin, ownerId: string): Promise<string[]> {
  const { data } = await admin.from('workspace_members').select('member_id, role').eq('owner_id', ownerId);
  const members = (data ?? []).filter((m: { role: string }) => PUBLISHERS.includes(m.role as never)).map((m: { member_id: string }) => m.member_id);
  return [...new Set([ownerId, ...members])];
}

/** Sends the notification to every device of these users, in each device's language. Returns how many devices got it. */
export async function sendPush(admin: Admin, userIds: string[], payload: (lang: 'en' | 'fr') => PushPayload): Promise<number> {
  if (!userIds.length || !configure()) return 0;
  const { data: subs } = await admin.from('push_subscriptions').select('id, endpoint, p256dh, auth, lang').in('user_id', userIds);
  let sent = 0;
  await Promise.all(
    (subs ?? []).map(async (s: { id: string; endpoint: string; p256dh: string; auth: string; lang: string }) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload(s.lang === 'fr' ? 'fr' : 'en')),
          { TTL: 60 * 60 * 12, urgency: 'high' }
        );
        sent++;
      } catch (err) {
        // 404 / 410: the browser dropped this subscription (notifications turned off, app removed)
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('id', s.id);
        else console.error('push failed', code, (err as Error).message);
      }
    })
  );
  return sent;
}
