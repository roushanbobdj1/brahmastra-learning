import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { speakingTopics,validFeedback } from '../supabase/functions/_shared/speaking-lab-lessons.ts';
import { speakingAcademyRequest } from '../supabase/functions/_shared/speaking-academy-request.ts';
const key=process.env.GEMINI_SPEAKING_ACADEMY_API_KEY;
const model=process.env.GEMINI_SPEAKING_MODEL||'gemini-3.1-flash-lite';
if(!key||process.env.SPEAKING_PROVIDER_TEST_APPROVED!=='true')throw new Error('Use an approved paid project and set SPEAKING_PROVIDER_TEST_APPROVED=true. No API key or audio should be pasted into chat.');
assert.match(model,/^gemini-[\w.-]{1,72}$/);
const dir=await mkdtemp(join(tmpdir(),'brahmastra-synthetic-'));
function run(program,args){const r=spawnSync(program,args,{stdio:'ignore'});if(r.status!==0)throw new Error(program+' failed; install espeak-ng and ffmpeg first.');}
try{
 for(const lang of ['en','hi']){
  const topic=speakingTopics.find(t=>t.id==='routine');
  // Deliberately non-personal, synthetic practice sentences.
  const sample=lang==='en'?'I wakes up at six. I drink water every morning.':'मैं सुबह छह बजे उठता हूँ। फिर पानी पीता हूँ।';
  const source=join(dir,lang+'-source.wav'),wav=join(dir,lang+'.wav');
  run('espeak-ng',['-v',lang,'-s','140','-w',source,sample]);
  run('ffmpeg',['-v','error','-y','-i',source,'-ar','16000','-ac','1','-c:a','pcm_s16le',wav]);
  const bytes=await readFile(wav);
  assert(bytes.length>32044&&bytes.length<960044,'Synthetic audio length');
  const result=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify(speakingAcademyRequest(model,lang,topic,bytes.toString('base64'))),signal:AbortSignal.timeout(45000)});
  if(!result.ok)throw new Error('Gemini '+lang+' returned HTTP '+result.status+' (no response body or keys logged).');
  const json=await result.json(),feedback=JSON.parse((json.candidates?.[0]?.content?.parts??[]).filter(p=>!p.thought).map(p=>p.text??'').join(''));
  assert(validFeedback(feedback),'Invalid structured '+lang+' feedback');
  assert(feedback.understandable,'AI did not understand synthetic '+lang+' speech');
  console.log('PASS live Gemini '+lang+': '+JSON.stringify({transcript:feedback.transcript,corrected:feedback.corrected,grammar:feedback.grammar,clarity:feedback.clarity,taskState:feedback.taskState}));
  if(lang==='en')await new Promise(resolve=>setTimeout(resolve,65000));
 }
}finally{await rm(dir,{recursive:true,force:true});}
