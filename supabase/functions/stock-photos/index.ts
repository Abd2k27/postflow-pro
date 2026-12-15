// Free stock photos from Pexels (https://www.pexels.com/api/). The API key stays on the server.
// Actions: "search" (query, page) and "download" (id) — download only ever fetches Pexels images.
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return json({ error: 'Unauthorized' }, 401);

    const key = Deno.env.get('PEXELS_API_KEY');
    if (!key) return json({ error: 'The free photo library is not set up yet.' }, 503);
    const pexels = (path: string) => fetch(`https://api.pexels.com/v1/${path}`, { headers: { Authorization: key } });

    const body = await req.json().catch(() => ({}));

    if (body.action === 'search') {
      const query = String(body.query ?? '').trim().slice(0, 100);
      const page = Math.min(Math.max(Number(body.page) || 1, 1), 50);
      const res = await pexels(
        query ? `search?query=${encodeURIComponent(query)}&per_page=24&page=${page}` : `curated?per_page=24&page=${page}`
      );
      if (!res.ok) return json({ error: 'The photo library is not available right now. Try again in a moment.' }, 502);
      const data = await res.json();
      return json({
        hasMore: !!data.next_page,
        photos: (data.photos ?? []).map((p: any) => ({
          id: p.id,
          thumb: p.src.medium,
          src: p.src.large2x,
          alt: p.alt ?? '',
          photographer: p.photographer,
          photographerUrl: p.photographer_url,
        })),
      });
    }

    if (body.action === 'download') {
      const id = Number(body.id);
      if (!Number.isInteger(id) || id <= 0) return json({ error: 'Invalid photo' }, 400);
      const meta = await pexels(`photos/${id}`);
      if (!meta.ok) return json({ error: 'Photo not found' }, 404);
      const photo = await meta.json();
      const url = new URL(photo.src.large2x);
      if (url.hostname !== 'images.pexels.com') return json({ error: 'Invalid photo' }, 400);
      // JPEG (Instagram only accepts JPEG), max 2048px wide.
      url.searchParams.set('fm', 'jpg');
      const img = await fetch(url);
      if (!img.ok) return json({ error: 'Download failed' }, 502);
      return new Response(img.body, { headers: { ...corsHeaders, 'Content-Type': 'image/jpeg' } });
    }

    return json({ error: 'Unknown action' }, 400);
  } catch (err) {
    return json({ error: (err as Error).message }, 400);
  }
});
