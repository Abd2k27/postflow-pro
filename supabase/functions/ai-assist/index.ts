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
const DAILY_LIMIT = 40;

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

interface GeminiRequest {
  system: string;
  contents: { role: 'user' | 'model'; parts: { text: string }[] }[];
  /** JSON schema when the answer must be structured (ideas, templates). */
  schema?: unknown;
  maxTokens?: number;
}

async function callGemini(key: string, model: string, req: GeminiRequest, noThinking = true): Promise<Response> {
  try {
    return await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      // Short answers never need long: give up after 25s and fall back / report.
      signal: AbortSignal.timeout(25_000),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.system }] },
        contents: req.contents,
        generationConfig: {
          temperature: 0.8,
          maxOutputTokens: req.maxTokens ?? 1024,
          // No "thinking": much faster and stays in the free quota (not every model accepts the setting).
          ...(noThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
          ...(req.schema ? { responseMimeType: 'application/json', responseSchema: req.schema } : {}),
        },
      }),
    });
  } catch (e) {
    console.error('Gemini call failed', model, (e as Error).name);
    return new Response(null, { status: 504 });
  }
}

const COPYWRITER = `You are a social media copywriter. ${RULES}`;
const STRATEGIST = [
  'You are a friendly social media marketing assistant for small businesses and creators, inside the PostFlow Pro scheduling app.',
  'Answer in the same language as the user. Be concrete and practical, keep answers short (a few short paragraphs or a short list).',
  'Use plain text with simple dashes for lists, no markdown headings, no bold.',
  'Never invent statistics. If you are not sure, say so.',
].join(' ');

const IDEAS_SCHEMA = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: { title: { type: 'STRING' }, body: { type: 'STRING' } },
    required: ['title', 'body'],
  },
};
const TEMPLATE_SCHEMA = {
  type: 'OBJECT',
  properties: { title: { type: 'STRING' }, body: { type: 'STRING' } },
  required: ['title', 'body'],
};

/** Builds the Gemini request for an action, or returns an error message. */
function buildRequest(action: string, text: string, platform?: string, history?: unknown, context?: string): GeminiRequest | string {
  if (TASKS[action]) {
    return { system: COPYWRITER, contents: [{ role: 'user', parts: [{ text: `${TASKS[action](platform)}\n\nInput:\n${text}` }] }] };
  }
  if (action === 'ideas') {
    return {
      system: STRATEGIST,
      schema: IDEAS_SCHEMA,
      maxTokens: 2048,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Give 6 varied, concrete social media post ideas for this business or topic. Mix formats (tips, behind the scenes, question to the audience, product highlight, story, trend). For each: a short title (max 8 words) and 1-2 sentences describing the post. Same language as the input.\n\nInput:\n${text}`,
            },
          ],
        },
      ],
    };
  }
  if (action === 'template') {
    return {
      system: STRATEGIST,
      schema: TEMPLATE_SCHEMA,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Create a reusable social media post template for this need. The body is a ready-to-fill post with [placeholders in square brackets] for the parts that change. Title: max 6 words. Same language as the input. No hashtags.\n\nInput:\n${text}`,
            },
          ],
        },
      ],
    };
  }
  if (action === 'ask') {
    // Short conversation: the last few turns, trimmed.
    const past = (Array.isArray(history) ? history : [])
      .slice(-6)
      .filter((m: any) => (m?.role === 'user' || m?.role === 'model') && typeof m.text === 'string')
      .map((m: any) => ({ role: m.role as 'user' | 'model', parts: [{ text: String(m.text).slice(0, 2000) }] }));
    // Data of the page the question was asked from (Insights, Community), built by the app
    const system = context
      ? `${STRATEGIST}\n\nThe user is looking at this data from their own PostFlow Pro account. Base your answer on it, quote its figures, and do not invent other figures:\n${context}`
      : STRATEGIST;
    return { system, maxTokens: 1500, contents: [...past, { role: 'user', parts: [{ text }] }] };
  }
  return 'Unknown action';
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
    if (!text) return json({ error: 'Write something first.' }, 400);
    if (text.length > 4000) return json({ error: 'The text is too long for the assistant.' }, 400);
    const context = typeof body.context === 'string' ? body.context.slice(0, 8000) : undefined;
    const request = buildRequest(action, text, platform, body.history, context);
    if (typeof request === 'string') return json({ error: request }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: used, error: usageError } = await admin.rpc('take_ai_request', { p_user: user.id, p_limit: DAILY_LIMIT });
    if (usageError) throw usageError;
    if (used === null) return json({ error: 'You have used all your AI requests for today. Come back tomorrow.' }, 429);

    const preferred = Deno.env.get('GEMINI_MODEL') || 'gemini-flash-latest';
    const attempts: [string, boolean][] = [
      [preferred, true],
      [preferred, false],
      ['gemini-flash-lite-latest', false],
    ];
    let res = new Response(null, { status: 504 });
    let model = preferred;
    // Main model; if it refuses or is busy, try it without the thinking setting, then the lighter model.
    for (const [m, noThinking] of attempts) {
      model = m;
      res = await callGemini(key, m, request, noThinking);
      if (res.ok || ![400, 404, 429, 500, 503, 504].includes(res.status)) break;
      console.error('Gemini attempt failed', m, noThinking, res.status);
    }
    if (!res.ok) {
      const raw = res.body ? await res.text() : '';
      console.error('Gemini error', res.status, raw.slice(0, 500));
      let detail = '';
      try {
        detail = String(JSON.parse(raw)?.error?.message ?? '').slice(0, 300);
      } catch { /* not JSON */ }
      return json(
        {
          error: res.status === 429 ? 'The AI Assistant is busy. Try again in a minute.' : 'The AI Assistant is not available right now.',
          code: res.status,
          model,
          detail,
        },
        502
      );
    }
    const data = await res.json();
    const out: string = (data.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join('').trim();
    if (!out) return json({ error: 'The AI Assistant could not write anything for this text.' }, 502);
    const remaining = Math.max(DAILY_LIMIT - used, 0);

    if (request.schema) {
      try {
        return json({ data: JSON.parse(out), remaining });
      } catch {
        return json({ error: 'The AI Assistant could not write anything for this text.' }, 502);
      }
    }
    return json({ text: out.replace(/^["“]|["”]$/g, '').trim(), remaining });
  } catch (err) {
    return json({ error: (err as Error).message }, 400);
  }
});
