import { createClient } from 'npm:@supabase/supabase-js@2.95.3';
import { geminiFetch } from './gemini-usage.ts';

const questionKey = () => Deno.env.get('GEMINI_QUESTION_API_KEY') || Deno.env.get('GEMINI_API_KEY') || '';
const keyFor = (feature: string) => feature === 'current-affairs-daily' ? Deno.env.get('GEMINI_VOICE_API_KEY') || '' : questionKey();
export const hasGeminiKey = (feature = '') => Boolean(keyFor(feature));

const client = () => createClient(Deno.env.get('SUPABASE_URL') || '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '',
  { auth: { persistSession: false } });

async function cooldown(roleKey: string): Promise<number> {
  try {
    const { data, error } = await client().rpc('gemini_cooldown_state', { role_key: roleKey });
    if (error) throw error;
    return data ? Date.parse(data) || 0 : 0;
  } catch (error) {
    console.warn('Gemini cooldown read failed', String(error));
    return 0;
  }
}

async function pause(roleKey: string, response: Response) {
  // 429 can mean a minute limit or a daily limit. Respect Retry-After when supplied,
  // and probe the primary again after a bounded interval otherwise.
  const retry = Number(response.headers.get('Retry-After'));
  const seconds = Number.isFinite(retry) && retry > 0 ? retry : 300;
  const retryAt = new Date(Date.now() + Math.min(3600, Math.max(30, seconds)) * 1000).toISOString();
  try {
    const { error } = await client().rpc('pause_gemini_key', { role_key: roleKey, retry_time: retryAt });
    if (error) throw error;
  } catch (error) { console.warn('Gemini cooldown update failed', String(error)); }
}

export async function routedGeminiFetch(feature: string, model: string, url: string, init: RequestInit) {
  const key = keyFor(feature);
  if (!key) return Response.json({ error: 'Gemini key is unavailable' }, { status: 503 });
  // Writing uses a text model with its own quota.
  const roleKey = feature === 'current-affairs-daily' ? 'voice' : feature === 'application-writing' ? `writing:question:${model}` : 'question';
  if (await cooldown(roleKey) > Date.now())
    return Response.json({ error: 'Gemini question account is cooling down' }, { status: 429 });
  const headers = new Headers(init.headers);
  headers.set('x-goog-api-key', key);
  const response = await geminiFetch(feature, model, url, { ...init, headers });
  if (response.status === 429) await pause(roleKey, response);
  return response;
}
