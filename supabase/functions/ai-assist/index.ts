// AI writing assistant for the composer, backed by Google Gemini (free tier).
// Secrets: GEMINI_API_KEY (required), GEMINI_MODEL (optional, default "gemini-flash-latest").
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

/** Requests per user per day: keeps everyone inside Gemini's free quota. */
const DAILY_LIMIT = 30;

const LIMITS: Record<string, number> = { instagram: 2200, tiktok: 2200, facebook: 5000, twitter: 280, youtube: 5000 };
const NAMES: Record<string, string> = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', twitter: 'X (Twitter)', youtube: 'YouTube' };

const TASKS: Record<string, (platform?: string) => string> = {
  improve: () => 'Rewrite this social media post so it is clearer and more engaging, with a strong first line. Keep the meaning.',
  shorter: () => 'Make this social media post shorter and punchier. Keep the key message.',
  casual: () => 'Rewrite this social media post in a warmer, more casual and friendly tone.',
  professional: () => 'Rewrite this social media post in a more professional, polished tone.',
  emojis: () => 'Add a few relevant emojis to this social media post. Do not change the wording otherwise.',
  hashtags: () =>
    'Suggest 8 to 12 relevant hashtags for this social media post, mixing popular and niche ones. Answer with the hashtags only, separated by spaces, each starting with #.',
  adapt: (p) =>
    `Adapt this post for ${NAMES[p ?? ''] ?? 'this platform'}: follow its usual style, length and conventions${p ? ` (max ${LIMITS[p] ?? 2200} characters)` : ''}. Do not add hashtags.`,
  write: () => 'Write an engaging social media post from this idea. Do not add hashtags.',
};

const RULES = [
  'Answer with the final text only: no introduction, no explanation, no quotes around it, no markdown.',
  'Write in the same language as the input text.',
  'Keep links, @mentions and numbers exactly as they are.',
  'Never invent facts, prices, dates or promises that are not in the input.',
].join(' ');

async function callGemini(key: string, model: string, task: string, text: string): Promise<Response> {
  try {
    return await fetchGemini(key, model, task, text);
  } catch (e) {
    console.error('Gemini call failed', model, (e as Error).name);
    return new Response(null, { status: 504 });
  }
}

function fetchGemini(key: string, model: string, task: string, text: string) {
  return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    // Short posts never need long: give up after 20s and fall back / report.
    signal: AbortSignal.timeout(20_000),
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: `You are a social media copywriter. ${RULES}` }] },
      contents: [{ role: 'user', parts: [{ text: `${task}\n\nInput:\n${text}` }] }],
      // No "thinking" for short copywriting: much faster and stays in the free quota.
      generationConfig: { temperature: 0.7, maxOutputTokens: 1024, thinkingConfig: { thinkingBudget: 0 } },
    }),
  });
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return json({ error: 'Unauthorized' }, 401);

    const key = Deno.env.get('GEMINI_API_KEY');
    if (!key) return json({ error: 'The AI Assistant is not set up yet.' }, 503);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? '');
    const text = String(body.text ?? '').trim();
    const platform = body.platform ? String(body.platform) : undefined;
    if (!TASKS[action]) return json({ error: 'Unknown action' }, 400);
    if (!text) return json({ error: 'Write something first.' }, 400);
    if (text.length > 4000) return json({ error: 'The text is too long for the assistant.' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: used, error: usageError } = await admin.rpc('take_ai_request', { p_user: user.id, p_limit: DAILY_LIMIT });
    if (usageError) throw usageError;
    if (used === null) return json({ error: 'You have used all your AI requests for today. Come back tomorrow.' }, 429);

    const task = TASKS[action](platform);
    const preferred = Deno.env.get('GEMINI_MODEL') || 'gemini-flash-latest';
    let res = await callGemini(key, preferred, task, text);
    // Fall back to the lighter model if the main one is unavailable or out of free quota.
    if (!res.ok && [404, 429, 503, 504].includes(res.status) && preferred !== 'gemini-flash-lite-latest') {
      res = await callGemini(key, 'gemini-flash-lite-latest', task, text);
    }
    if (!res.ok) {
      console.error('Gemini error', res.status, res.body ? (await res.text()).slice(0, 500) : '');
      return json(
        {
          error: res.status === 429 ? 'The AI Assistant is busy. Try again in a minute.' : 'The AI Assistant is not available right now.',
          code: res.status,
        },
        502
      );
    }
    const data = await res.json();
    const out: string = (data.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join('').trim();
    if (!out) return json({ error: 'The AI Assistant could not write anything for this text.' }, 502);

    return json({ text: out.replace(/^["“]|["”]$/g, '').trim(), remaining: Math.max(DAILY_LIMIT - used, 0) });
  } catch (err) {
    return json({ error: (err as Error).message }, 400);
  }
});
