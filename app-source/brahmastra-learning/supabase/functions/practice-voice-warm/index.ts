import { createClient } from 'npm:@supabase/supabase-js@2.95.3';
import { routedGeminiFetch, hasGeminiKey } from '../_shared/gemini-router.ts';

const env = (key: string) => Deno.env.get(key) ?? '';
const model = 'gemini-3.8-flash-lite-tts';
type Job = { id: string; text_value: string; language: 'en' | 'hi'; voice: 'Kore' | 'Puck' };

async function clipName(job: Job) {
  const text = job.text_value.normalize('NFC').replace(/\s+/gu,' ').trim();
  const bytes = new TextEncoder().encode(JSON.stringify([1,model,text,job.language,job.voice]));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return Array.from(digest,byte => byte.toString(16).padStart(2,'0')).join('') + '.wav';
}

async function generate(job: Job) {
  const style = job.language === 'hi'
    ? 'Clear, patient speech for a Hindi lesson. Pronounce Hindi naturally and preserve any English words as written.'
    : 'Clear, patient Indian English for a language lesson. Pronounce any Hindi words naturally.';
  const response = await routedGeminiFetch('course-voice-warm',model,
    'https://generativelanguage.googleapis.com/v1beta/interactions', {
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({model,store:false,input:[{type:'user_input',content:[{
        type:'text',text:job.text_value.normalize('NFC').replace(/\s+/gu,' ').trim(),
        annotations:[{type:'speech_metadata',style}],
      }]}],response_format:{type:'audio'},generation_config:{speech_config:[{voice:job.voice}]}}),
      signal:AbortSignal.timeout(24000),
    },'voice');
  if (!response.ok) {
    if (response.status === 429) {
      const detail = await response.json().catch(() => null);
      const message = typeof detail?.error?.message === 'string' ? detail.error.message : '';
      const match = message.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/i);
      const seconds = match ? Number(match[1] ?? 0)*3600 + Number(match[2] ?? 0)*60 + Number(match[3] ?? 0) : 3600;
      throw new Error('gemini_429:' + Math.max(60,Math.min(seconds+60,86400)));
    }
    throw new Error('gemini_' + response.status);
  }
  const result = await response.json();
  const parts = (Array.isArray(result?.steps) ? result.steps : [])
    .flatMap((step: {type?: string; content?: {type?: string; data?: string}[]}) =>
      step.type === 'model_output' && Array.isArray(step.content) ? step.content : []);
  const encoded = parts.findLast((part: {type?: string}) => part.type === 'audio')?.data;
  if (typeof encoded !== 'string' || encoded.length > 7_000_000) throw new Error('invalid_audio');
  const audio = Uint8Array.from(atob(encoded),(char: string) => char.charCodeAt(0));
  const tag = (offset: number) => String.fromCharCode(...audio.subarray(offset,offset+4));
  if (audio.length<=44 || audio.length>5*1024*1024 || tag(0)!=='RIFF' || tag(8)!=='WAVE')
    throw new Error('invalid_wav');
  return audio;
}

Deno.serve(async request => {
  if (request.method !== 'POST') return Response.json({error:'Use POST'},{status:405});
  if (!env('EDITORIAL_CRON_SECRET') || request.headers.get('x-editorial-cron') !== env('EDITORIAL_CRON_SECRET'))
    return Response.json({error:'Not authorized'},{status:403});
  if (!hasGeminiKey() || !env('SUPABASE_SERVICE_ROLE_KEY'))
    return Response.json({error:'Voice is not configured'},{status:503});
  const server = createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),
    {auth:{persistSession:false}});
  const {data,error} = await server.rpc('claim_practice_voice_jobs',{batch_size:2});
  if (error) return Response.json({error:'Could not claim voice jobs'},{status:500});
  let generated=0,existing=0,failed=0;
  for (const job of (data ?? []) as Job[]) {
    try {
      const name = await clipName(job);
      const storage = server.storage.from('course-voice');
      const found = await storage.info(name);
      if (found.data) existing++;
      else {
        const audio = await generate(job);
        const uploaded = await storage.upload(name,audio,{contentType:'audio/wav',cacheControl:'31536000',upsert:true});
        if (uploaded.error) throw new Error('upload_failed');
        generated++;
      }
      const done = await server.rpc('finish_practice_voice_job',{job_id:job.id,succeeded:true});
      if (done.error) throw new Error('completion_failed');
    } catch (cause) {
      failed++;
      const failure = cause instanceof Error ? cause.message : 'unknown';
      console.warn('Practice voice job',job.id,failure);
      await server.rpc('finish_practice_voice_job',{
        job_id:job.id,succeeded:false,failure_code:failure,
      });
      if (failure.startsWith('gemini_429:')) break;
    }
  }
  return Response.json({claimed:(data ?? []).length,generated,existing,failed});
});
