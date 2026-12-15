import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Fetches and parses an RSS/Atom feed for the Create > Feeds tab (browsers can't, because of CORS).
// Only public http(s) URLs are fetched; internal hosts are refused.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const MAX_BYTES = 2_000_000;

function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h.startsWith('::ffff:')) return isBlockedHost(h.slice(7));
  if (h === '::' || h === '::1') return true;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h.includes(':')) return /^(fc|fd|fe8|fe9|fea|feb)/.test(h);
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return (
    a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  );
}

async function resolvesToPrivate(hostname: string): Promise<boolean> {
  if (/^[\d.]+$/.test(hostname) || hostname.includes(':')) return isBlockedHost(hostname);
  try {
    const records = [
      ...(await Deno.resolveDns(hostname, 'A').catch(() => [] as string[])),
      ...(await Deno.resolveDns(hostname, 'AAAA').catch(() => [] as string[])),
    ];
    return records.some((ip) => isBlockedHost(ip));
  } catch {
    return false;
  }
}

function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&');
}
const strip = (html: string) => decode(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decode(m[1]).trim() : '';
};
const attr = (xml: string, name: string, a: string) => {
  const m = xml.match(new RegExp(`<${name}\\b[^>]*\\b${a}=["']([^"']+)["']`, 'i'));
  return m ? decode(m[1]) : '';
};

function parseFeed(xml: string) {
  const isAtom = /<feed[\s>]/i.test(xml) && !/<rss[\s>]/i.test(xml);
  const blocks = xml.match(isAtom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  const head = xml.split(isAtom ? /<entry[\s>]/i : /<item[\s>]/i)[0];
  const title = strip(tag(head, 'title'));
  const siteUrl = isAtom ? attr(head, 'link', 'href') : strip(tag(head, 'link'));
  const items = blocks.slice(0, 30).map((b) => {
    const link = isAtom ? attr(b, 'link', 'href') : strip(tag(b, 'link')) || strip(tag(b, 'guid'));
    const html = tag(b, 'content:encoded') || tag(b, 'description') || tag(b, 'summary') || tag(b, 'content');
    const image =
      attr(b, 'media:content', 'url') || attr(b, 'media:thumbnail', 'url') ||
      (attr(b, 'enclosure', 'type').startsWith('image') ? attr(b, 'enclosure', 'url') : '') ||
      (decode(html).match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] ?? '');
    return {
      title: strip(tag(b, 'title')),
      link,
      summary: strip(html).slice(0, 280),
      image: /^https?:\/\//.test(image) ? image : null,
      publishedAt: tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date') || null,
    };
  });
  return { title, siteUrl, items };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return json({ error: 'Unauthorized' }, 401);

    const { url } = await req.json().catch(() => ({ url: '' }));
    let target: URL;
    try {
      target = new URL(String(url).trim());
    } catch {
      return json({ error: 'Enter a valid feed URL' }, 400);
    }

    // Follow up to 3 redirects ourselves so every hop is checked against internal addresses.
    let res: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      if (!['http:', 'https:'].includes(target.protocol)) return json({ error: 'Only http(s) feeds are supported' }, 400);
      if (target.port && !['80', '443'].includes(target.port)) return json({ error: 'This feed address is not allowed' }, 400);
      if (isBlockedHost(target.hostname) || (await resolvesToPrivate(target.hostname))) {
        return json({ error: 'This feed address is not allowed' }, 400);
      }
      res = await fetch(target, {
        headers: { 'User-Agent': 'PostFlowPro-FeedReader/1.0', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      });
      const location = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && location) {
        await res.body?.cancel();
        target = new URL(location, target);
        res = null;
        continue;
      }
      break;
    }
    if (!res) return json({ error: 'This feed redirects too many times' }, 400);
    if (!res.ok) return json({ error: `The feed answered ${res.status}` }, 400);
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > MAX_BYTES) return json({ error: 'This feed is too large' }, 400);
    const xml = new TextDecoder().decode(buf);
    if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(xml)) return json({ error: 'No RSS or Atom feed found at this address' }, 400);

    return json(parseFeed(xml));
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not read this feed' }, 400);
  }
});
