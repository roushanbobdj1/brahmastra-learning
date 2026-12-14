import { createClient } from 'npm:@supabase/supabase-js@2.95.3';
import { routedGeminiFetch, hasGeminiKey } from '../_shared/gemini-router.ts';
import manifest from './manifest.json' with { type: 'json' };

const env = (name: string) => Deno.env.get(name) ?? '';
const model = 'gemini-3.8-flash-lite-tts';
const maxAudioBytes = 5 * 1024 * 1024;
type Voice = 'Kore' | 'Puck';
type Job = { clip_index: number; voice: Voice };
type AudioPart = { type?: string; data?: string };
type InteractionStep = { type?: string; content?: AudioPart[] };

async function secretMatches(candidate: string, expected: string) {
  if (!candidate || !expected) return false;
  const encode = new TextEncoder();
  const [a, b] = await Promise.all([candidate, expected].map(value => crypto.subtle.digest('SHA-256', encode.encode(value))));
  const right = new Uint8Array(b);
  return new Uint8Array(a).reduce((difference, byte, index) => difference | (byte ^ right[index]), 0) === 0;
}

async function clipId(text: string, language: string, voice: Voice) {
  const input = new TextEncoder().encode(JSON.stringify([1, model, text, language, voice]));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', input));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') + '.wav';
}

async function generate(text: string, language: string, voice: Voice) {
  const style = language === 'hi'
    ? 'Clear, patient speech for a Hindi lesson. Pronounce Hindi naturally and preserve any English words as written.'
    : 'Clear, patient Indian English for a language lesson. Pronounce any Hindi words naturally.';
  const response = await routedGeminiFetch('course-voice-warm', model, 'https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model, store: false,
      input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style }] }] }],
      response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice }] },
    }),
    signal: AbortSignal.timeout(24000),
  }, 'voice');
  if (!response.ok) {
    if (response.status === 429) {
      const detail = await response.json().catch(() => null);
      const message = typeof detail?.error?.message === 'string' ? detail.error.message : '';
      const retry = message.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/i);
      const seconds = retry ? Number(retry[1] ?? 0) * 3600 + Number(retry[2] ?? 0) * 60 + Number(retry[3] ?? 0) : 3600;
      console.warn('Gemini course voice limit; retry seconds:', seconds);
      throw new Error('gemini_429:' + Math.max(60, Math.min(seconds + 60, 86400)));
    }
    throw new Error('gemini_' + response.status);
  }
  const result = await response.json();
  const steps: InteractionStep[] = Array.isArray(result?.steps) ? result.steps : [];
  const output = steps.flatMap(step => step?.type === 'model_output' && Array.isArray(step.content) ? step.content : [])
    .findLast(part => part?.type === 'audio');
  if (typeof output?.data !== 'string' || output.data.length > Math.ceil(maxAudioBytes / 3) * 4) throw new Error('invalid_audio');
  const audio = Uint8Array.from(atob(output.data), byte => byte.charCodeAt(0));
  const tag = (offset: number) => String.fromCharCode(...audio.subarray(offset, offset + 4));
  if (audio.length <= 44 || audio.length > maxAudioBytes || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('invalid_wav');
  return audio;
}

Deno.serve(async request => {
  if (request.method !== 'POST') return Response.json({ error: 'Use POST' }, { status: 405 });
  if (!await secretMatches(request.headers.get('x-editorial-cron') ?? '', env('EDITORIAL_CRON_SECRET'))) {
    return Response.json({ error: 'Not authorized' }, { status: 403 });
  }
  if (!hasGeminiKey() || !env('SUPABASE_SERVICE_ROLE_KEY')) {
    return Response.json({ error: 'Course audio is not configured' }, { status: 503 });
  }
  const server = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { data: jobs, error } = await server.rpc('claim_course_voice_jobs', { batch_size: 8 });
  if (error) return Response.json({ error: 'Could not claim course audio jobs' }, { status: 500 });
  const queue = jobs as Job[];
  let generated = 0;
  let alreadyPresent = 0;
  let failed = 0;
  let quotaWait = '';
  const work = [...queue];
  async function run() {
    while (work.length) {
      const job = work.shift()!;
      try {
        if (quotaWait) throw new Error(quotaWait);
        const item = manifest[job.clip_index];
        if (!item || !['en', 'hi'].includes(item.language) || !item.text) throw new Error('invalid_manifest');
        const name = await clipId(item.text, item.language, job.voice);
        const storage = server.storage.from('course-voice');
        const existing = await storage.info(name);
        if (existing.data) alreadyPresent++;
        else {
          const audio = await generate(item.text, item.language, job.voice);
          const uploaded = await storage.upload(name, audio, { contentType: 'audio/wav', cacheControl: '31536000', upsert: true });
          if (uploaded.error) throw new Error('upload_failed');
          generated++;
        }
        const done = await server.rpc('finish_course_voice_job', {
          job_index: job.clip_index, job_voice: job.voice, succeeded: true,
        });
        if (done.error) throw new Error('completion_failed');
      } catch (cause) {
        failed++;
        const failure = cause instanceof Error ? cause.message : 'unknown';
        if (failure.startsWith('gemini_429:')) quotaWait = failure;
        console.warn('Course voice job', job.clip_index, job.voice, failure);
        await server.rpc('finish_course_voice_job', {
          job_index: job.clip_index, job_voice: job.voice, succeeded: false, failure_code: failure,
        });
      }
    }
  }
  await Promise.all([run(), run(), run()]);
  return Response.json({ claimed: queue.length, generated, alreadyPresent, failed });
});
