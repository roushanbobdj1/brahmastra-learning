import { createClient } from 'npm:@supabase/supabase-js@2.95.3';
import { geminiFetch } from './gemini-usage.ts';

type Role = 'question' | 'voice';
const keys = () => ({
  question: Deno.env.get('GEMINI_QUESTION_API_KEY') || Deno.env.get('GEMINI_API_KEY') || '',
  voice: Deno.env.get('GEMINI_VOICE_API_KEY') || '',
});
export const hasGeminiKey = () => Object.values(keys()).some(Boolean);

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

export async function routedGeminiFetch(feature: string, model: string, url: string, init: RequestInit, preferred: Role) {
  const configured = keys();
  const other: Role = preferred === 'question' ? 'voice' : 'question';
  const order: Role[] = configured[preferred] ? [preferred, other] : [other];
  let last: Response | undefined;
  let failure: unknown;
  for (const role of order) {
    if (!configured[role] || (role !== order[order.length - 1] && configured[role] === configured[other])) continue;
    // Writing uses a text model with its own quota. Its cooldown is scoped to that model and key.
    const roleKey = feature === 'application-writing' ? `writing:${role}:${model}` : role;
    if (await cooldown(roleKey) > Date.now()) continue;
    try {
      const headers = new Headers(init.headers);
      headers.set('x-goog-api-key', configured[role]);
      const response = await geminiFetch(feature, model, url, {
        ...init, headers,
      });
      last = response;
      if (response.status === 429) {
        await pause(roleKey, response);
        continue;
      }
      if (response.status >= 500) continue;
      return response;
    } catch (error) {
      failure = error;
    }
  }
  if (last) return last;
  if (failure) throw failure;
  return Response.json({ error: 'Gemini accounts are cooling down' }, { status: 429 });
}
