import { createClient } from 'npm:@supabase/supabase-js@2.95.3';
import { geminiFetch } from '../_shared/gemini-usage.ts';

const env = (name: string) => Deno.env.get(name) ?? '';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body),
  { status, headers: { 'Content-Type': 'application/json' } });
const schema = { type: 'array', items: { type: 'object', properties: {
  type: { type: 'string' }, language: { type: 'string' }, prompt: { type: 'string' },
  options: { type: 'array', items: { type: 'string' } }, answer: { type: 'integer' },
  explanation: { type: 'string' }, revision: { type: 'string' },
}, required: ['type','language','prompt','options','answer','explanation','revision'] } };
type Job = { step: number; needed: number; attempts: number };
type Draft = { type: string; language: string; prompt: string; options: string[];
  answer: number; explanation: string; revision: string };
const levels = [
  { name: 'Beginner', start: 1, end: 10 }, { name: 'Foundation', start: 11, end: 30 },
  { name: 'Intermediate', start: 31, end: 60 }, { name: 'Advanced', start: 61, end: 100 },
  { name: 'Master', start: 101, end: 150 },
];
function valid(draft: unknown): draft is Draft {
  if (!draft || typeof draft !== 'object') return false;
  const q = draft as Record<string, unknown>;
  return q.type === 'mcq' && ['en','hi'].includes(String(q.language)) &&
    typeof q.prompt === 'string' && q.prompt.trim().length >= 20 && q.prompt.length <= 500 &&
    Array.isArray(q.options) && q.options.length === 4 && q.options.every(value => typeof value === 'string' && value.trim()) &&
    new Set(q.options.map(value => value.trim().toLowerCase())).size === 4 &&
    Number.isInteger(q.answer) && Number(q.answer) >= 0 && Number(q.answer) <= 3 &&
    typeof q.explanation === 'string' && q.explanation.length >= 25 &&
    typeof q.revision === 'string' && q.revision.length >= 10;
}

async function generate(job: Job, day: string): Promise<Draft[]> {
  const tier = levels.find(level => job.step <= level.end)!;
  const within = job.step - tier.start + 1;
  const model = env('GEMINI_PRACTICE_MODEL') || 'gemini-3.1-flash-lite';
  if (!/^gemini-[\w.-]+$/.test(model)) throw new Error('Invalid Gemini model');
  const en = (job.step + Number(day.slice(-2))) % 2 ? 3 : 2;
  const request = `Create exactly ${job.needed} original language-learning multiple-choice questions for progression step ${job.step}/150, ${tier.name} ${within}/${tier.end-tier.start+1}. Use a gradual difficulty appropriate to this point in the tier. Aim for ${en} English items and ${job.needed-en} Hindi items when making five; for smaller batches balance languages. Every item must have type "mcq", language "en" or "hi", a specific practical prompt, exactly four distinct plausible answer strings, zero-based answer index, accurate teaching explanation of at least 25 characters, and a short useful revision note of at least 10 characters. Hindi items must use natural Devanagari. For English items include Hindi support in the explanation when it helps. Avoid trick questions, recycled beginner grammar at advanced tiers, sensitive facts, and near-duplicate prompts. Return only the JSON array. Date ${day}.`;
  const response = await geminiFetch('practice-generator',model,
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env('GEMINI_API_KEY') },
      body: JSON.stringify({ contents: [{ parts: [{ text: request }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema, maxOutputTokens: 4000 } }),
      signal: AbortSignal.timeout(23000),
    });
  if (response.status === 429) throw new Error('Gemini quota exceeded (HTTP 429)');
  if (!response.ok) throw new Error(`Gemini request failed (HTTP ${response.status})`);
  const body = await response.json();
  const raw = body.candidates?.[0]?.content?.parts?.filter((part: { thought?: boolean }) => !part.thought)
    .map((part: { text?: string }) => part.text ?? '').join('');
  const parsed: unknown = JSON.parse(raw || 'null');
  if (!Array.isArray(parsed)) throw new Error('Gemini returned no question array');
  const distinct = new Set<string>();
  return parsed.filter(valid).filter((draft: Draft) => {
    const key = draft.language + ':' + draft.prompt.trim().toLowerCase();
    if (distinct.has(key)) return false;
    distinct.add(key); return true;
  }).slice(0,job.needed);
}

Deno.serve(async request => {
  if (request.method !== 'POST') return json({ error: 'Use POST' },405);
  if (!env('EDITORIAL_CRON_SECRET') || request.headers.get('x-editorial-cron') !== env('EDITORIAL_CRON_SECRET'))
    return json({ error: 'Unauthorized' },401);
  if (!env('GEMINI_API_KEY')) return json({ status: 'starter_bank_only', reason: 'Gemini key is unavailable' });
  const server = createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'));
  const reserved = await server.rpc('reserve_practice_generation',{ batch_size: 2 });
  if (reserved.error) return json({ error: reserved.error.message },500);
  const { day, jobs } = reserved.data as { day: string; jobs: Job[] };
  const results = [];
  for (const job of jobs) {
    let drafts: Draft[] = []; let failure: string | null = null;
    try { drafts = await generate(job,day); }
    catch (error) { failure = error instanceof Error ? error.message : 'Generation failed'; }
    const saved = await server.rpc('finish_practice_generation',
      { day_key: day, step_key: job.step, drafts, failure });
    results.push({ step: job.step, ...saved.data, error: saved.error?.message ?? failure });
    if (failure?.includes('429')) break;
  }
  return json({ day, results });
});
