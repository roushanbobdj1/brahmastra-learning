import { createClient } from 'npm:@supabase/supabase-js@2.95.3';
import { routedGeminiFetch, hasGeminiKey } from '../_shared/gemini-router.ts';

const env = (name: string) => Deno.env.get(name) ?? '';
const bucket = 'lesson-voice';
const model = 'gemini-3.8-flash-lite-tts';
const maxAudioBytes = 5 * 1024 * 1024;

type AudioPart = { type?: string; data?: string };
type InteractionStep = { type?: string; content?: AudioPart[] };
const headers = {
  'Access-Control-Allow-Origin': env('APP_ORIGIN'),
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
  Vary: 'Origin',
};
const problem = (error: string, status: number) => Response.json({ error }, { status, headers });
const unavailable = () => problem('Gemini voice is temporarily unavailable. Try again shortly.', 503);

async function clipId(text: string, language: string, voice: string) {
  const input = new TextEncoder().encode(JSON.stringify([1, model, text, language, voice]));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', input));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') + '.wav';
}

function audioResponse(audio: BodyInit) {
  // Supabase Functions returns a Blob to the web client for octet-stream responses.
  return new Response(audio, { headers: { ...headers, 'Content-Type': 'application/octet-stream' } });
}

Deno.serve(async request => {
  const origin = request.headers.get('Origin');
  if (origin && origin !== env('APP_ORIGIN')) return problem('Origin not permitted', 403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return problem('Use POST', 405);
  if (Number(request.headers.get('Content-Length')) > 24_000) return problem('This passage is too long to read aloud.', 413);
  const body = await request.json().catch(() => null);
  const welcome = body?.sample === 'welcome';
  const language = welcome ? 'en' : body?.language;
  const voice = welcome ? 'Kore' : body?.voice;
  const input = welcome ? 'Hello! Welcome to Brahmastra.' : body?.text;
  const text = typeof input === 'string' ? input.normalize('NFC').replace(/\s+/gu, ' ').trim() : '';
  if (!text || text.length > 3000 || !['en', 'hi'].includes(language) || !['Kore', 'Puck'].includes(voice)) {
    return problem('Enter a passage of up to 3,000 characters to read aloud.', 400);
  }

  try {
    const server = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
    let learner: string | null = null;
    if (!welcome) {
      const bearer = request.headers.get('Authorization') ?? '';
      if (!bearer.startsWith('Bearer ')) return problem('Sign in to hear Gemini lesson audio.', 401);
      const { data: { user } } = await server.auth.getUser(bearer.slice(7));
      if (!user || user.is_anonymous) return problem('Sign in to hear Gemini lesson audio.', 401);
      learner = user.id;
    }

    const clip = await clipId(text, language, voice);
    const storage = server.storage.from(bucket);
    // Course clips use the same content hash and model. Serve finished warm clips
    // before reserving a new generation, so cached audio never consumes quota.
    const { data: prepared } = await server.storage.from('course-voice').download(clip);
    if (prepared) return audioResponse(prepared);
    const { data: state, error } = await server.rpc('reserve_lesson_voice', { clip, learner });
    if (error) throw new Error('Voice reservation failed: ' + error.code);
    if (state === 'cached') {
      const { data, error: downloadError } = await storage.download(clip);
      if (downloadError || !data) throw new Error('Voice cache download failed');
      return audioResponse(data);
    }
    if (state === 'pending') return problem('Audio is being prepared.', 409);
    if (state === 'limited') return problem('The new audio limit has been reached for today. Saved audio is still available.', 429);
    if (state !== 'generate' || !hasGeminiKey()) return unavailable();

    const style = language === 'hi'
      ? 'Clear, patient speech for a Hindi lesson. Pronounce Hindi naturally and preserve any English words as written.'
      : 'Clear, patient Indian English for a language lesson. Pronounce any Hindi words naturally.';
    const response = await routedGeminiFetch('lesson-voice', model, 'https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        store: false,
        input: [{
          type: 'user_input',
          content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style }] }],
        }],
        response_format: { type: 'audio' },
        generation_config: { speech_config: [{ voice }] },
      }),
      signal: AbortSignal.timeout(24000),
    }, 'voice');
    if (!response.ok) {
      console.warn('Gemini lesson voice HTTP', response.status);
      return unavailable();
    }

    const result = await response.json();
    const steps: InteractionStep[] = Array.isArray(result?.steps) ? result.steps : [];
    const output = steps.flatMap(step => step?.type === 'model_output' && Array.isArray(step.content) ? step.content : [])
      .findLast(part => part?.type === 'audio');
    if (typeof output?.data !== 'string' || output.data.length > Math.ceil(maxAudioBytes / 3) * 4) {
      throw new Error('Invalid Gemini audio size');
    }
    const audio = Uint8Array.from(atob(output.data), byte => byte.charCodeAt(0));
    const tag = (offset: number) => String.fromCharCode(...audio.subarray(offset, offset + 4));
    if (audio.length <= 44 || audio.length > maxAudioBytes || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') {
      throw new Error('Gemini did not return WAV audio');
    }
    const { error: uploadError } = await storage.upload(clip, audio, { contentType: 'audio/wav' });
    if (uploadError) console.warn('Gemini voice cache upload failed');
    return audioResponse(audio);
  } catch (error) {
    console.warn('Gemini lesson voice failed:', error instanceof Error ? error.message : 'unknown error');
    return unavailable();
  }
});
