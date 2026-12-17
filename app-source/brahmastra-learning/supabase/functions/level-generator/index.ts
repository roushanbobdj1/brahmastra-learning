import { createClient } from 'npm:@supabase/supabase-js@2.95.3';
import { routedGeminiFetch, hasGeminiKey } from '../_shared/gemini-router.ts';
import { filterVerdicts } from './quality.ts';
const env=(name:string)=>Deno.env.get(name)||'';
const json=(body:unknown,status=200)=>Response.json(body,{status});
const db=()=>createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}});
const model=(feature:string)=>env(feature==='practice-review'?'GEMINI_REVIEW_MODEL':'GEMINI_PRACTICE_MODEL')||'gemini-3.1-flash-lite';
async function ask(feature:string,prompt:string) {
  if(!hasGeminiKey(feature)) return {error:'key_unavailable',retry:900};
  const response=await routedGeminiFetch(feature,model(feature),'https://generativelanguage.googleapis.com/v1beta/models/'+model(feature)+':generateContent',{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],
    generationConfig:{responseMimeType:'application/json',temperature:0.25,maxOutputTokens:12000}}),
   signal:AbortSignal.timeout(90000)
  });
  if(!response.ok) {
   const body=await response.json().catch(()=>null);
   const retryAt=Date.parse(body?.retryAt??'');
   const seconds=Number(response.headers.get('Retry-After'));
   return {error:response.status===429?'quota_wait':'provider_'+response.status,
     retry:response.status===429?Math.max(60,Math.min(86400,Number.isFinite(retryAt)?Math.ceil((retryAt-Date.now())/1000):seconds>0?seconds:900)):900};
  }
  const data=await response.json();
  try {
   const value=JSON.parse(data.candidates?.[0]?.content?.parts?.filter((p:any)=>!p.thought).map((p:any)=>p.text??'').join('')??'null');
   if(!Array.isArray(value)) throw Error('Expected array');
   return {value};
  }catch{return {error:'invalid_json',retry:120};}
}
export const generatePrompt=(job:any)=>`Create ${job.needed} ORIGINAL grammar practice questions for language ${job.language}, level ${job.level}, assessment ${job.assessment}, format ${job.format}.
Use this curriculum, difficulty and scope: ${JSON.stringify({curriculum:job.curriculum,scope:job.scope})}.
Level 1 starts at Class 5. Increase reasoning and language complexity appropriately. Use only the specified scope's topic as the exact skill string. Prefer the underrepresented topic ${job.preferredSkill} for these candidates. Revision and mastery questions should cover multiple prior topics across batches.
Return a JSON array of {question,solution}. Each question has language, format, type, prompt, skill, explanation, rule, rule_usage, method (steps to solve), examples (exactly two DIFFERENT extra examples), common_mistake, trick. Write Hindi in natural Devanagari and English in clear age-appropriate language. Explain why the answer is correct and why a likely error is wrong. Do not include generic explanations, paired questions, alphabet drills, or repeat examples from the lesson. Question prompt must be self-contained.
For mcq/find_mistake/correction/vocabulary/reading use type "mcq", four distinct plausible options and solution {type:"mcq",value:"exact option"}. Reading requires a passage and a question that depends on it.
For fill, transformation, sentence_creation use type "fill", solution {type:"fill",value:"canonical answer",variants:["canonical answer",...]}; no options. Sentence creation must be a constrained task with specified required words, tense and meaning, and all acceptable equivalent variants, not open-ended writing. Arrangement type uses tiles and solution value ordered array; matching uses left/right arrays and solution value mapping each left to one different right.
Reject semantic duplicates, including replacing names, numbers, objects, locations or swapping option order. Do not reuse these examples: ${JSON.stringify(job.examples)}.
Return JSON only.`;
export const reviewPrompt=(job:any)=>`Independently solve and critically review every candidate for language, level and format, scope and pedagogy. Use curriculum ${JSON.stringify({curriculum:job.curriculum,scope:job.scope})}. Reject ambiguous/incorrect options, invalid answers/variants, misleading grammar, unclear Hindi/English, repetitive templates, generic feedback, implausible distractors and semantic near duplicates (including name, number, location substitutions). Compare prior questions ${JSON.stringify(job.examples)} AND the other candidates.
Each candidate must receive one JSON verdict {index,approved,answerCorrect,unambiguous,formatCorrect,levelAppropriate,feedbackCorrect,original,scopeCorrect,semanticKey}. Booleans for each check, approved only if every check passes. semanticKey must be a canonical language-independent description of the underlying question structure, tested concept, reasoning and answer relationship; remove names, numbers and superficial scenario changes; paraphrases of the same operation must yield the same key. Do not change the supplied answer. For constrained sentence creation, reject if ordinary valid answers would be unfairly marked wrong.
Candidates: ${JSON.stringify(job.drafts)}. Return JSON array only.`;

Deno.serve(async request=>{
 if(request.method!=='POST'||!env('EDITORIAL_CRON_SECRET')||request.headers.get('x-editorial-cron')!==env('EDITORIAL_CRON_SECRET')) return json({error:'Unauthorized'},401);
 const client=db();const {data:job,error}=await client.rpc('claim_level_generation');
 if(error)return json({error:'claim_failed'},503);
 if(!job)return json({status:'paused_or_no_work'});
 try {
  const result=await ask(job.phase==='review'?'practice-review':'practice-generator',job.phase==='review'?reviewPrompt(job):generatePrompt(job));
  if(result.error){
   const {error}=await client.rpc('stage_level_generation',{job_key:job.id,candidates:null,failure:result.error,retry_seconds:result.retry});
   return json({status:result.error,settled:!error},error?503:200);
  }
  if(job.phase==='generate'){
   const values=result.value!.slice(0,job.needed);
   const {error}=await client.rpc('stage_level_generation',{job_key:job.id,candidates:values});
   return json({status:error?'stage_failed':'awaiting_review',generated:values.length},error?503:200);
  }
  const verdicts=filterVerdicts(job.drafts,result.value!,job.examples??[]);
  const {data,error}=await client.rpc('finish_level_generation',{job_key:job.id,verdicts});
  return json(error?{error:'review_save_failed'}:data,error?503:200);
 }catch{
  await client.rpc('stage_level_generation',{job_key:job.id,candidates:null,failure:'worker_failure',retry_seconds:120});
  return json({status:'retry_wait'},503);
 }
});
