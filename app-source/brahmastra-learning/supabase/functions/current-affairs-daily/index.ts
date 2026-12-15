import { createClient } from 'npm:@supabase/supabase-js@2.95.3';
import { fetchNewsEvidence } from '../_shared/news-evidence.ts';
import { routedGeminiFetch, hasGeminiKey } from '../_shared/gemini-router.ts';

const env = (name: string) => Deno.env.get(name) || '';
const json = (body: unknown, status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const client = () => createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}});
const usable = (value: unknown, min=4) => typeof value==='string' && value.trim().length>=min;
type Draft = { evidence: number; en: { question: string; options: string[]; explanation: string }; hi: { question: string; options: string[]; explanation: string }; answer: number };
function validate(raw: unknown, evidence: Awaited<ReturnType<typeof fetchNewsEvidence>>) {
  if (!Array.isArray(raw) || raw.length!==10) throw new Error('invalid_question_count');
  const used = new Set<number>();
  const titles: string[][]=[];
  return raw.map((item: Draft,index) => {
    if (!Number.isInteger(item?.evidence) || item.evidence<0 || item.evidence>=evidence.length || used.has(item.evidence)) throw new Error('duplicate_or_invalid_source');
    used.add(item.evidence);
    const words=(evidence[item.evidence].title||'').toLowerCase().match(/[a-z]{4,}/g)?.filter(word=>
      !['news','hindu','says','india','indian','recent','report','about','world','their','from','with','over','into'].includes(word))||[];
    if (titles.some(previous=>words.filter(word=>previous.includes(word)).length>=3)) throw new Error('repeated_news_topic');
    titles.push(words);
    if (!Number.isInteger(item.answer) || item.answer<0 || item.answer>3) throw new Error('invalid_answer');
    for (const language of ['en','hi'] as const) {
      const text=item[language];
      if (!usable(text?.question,15) || !usable(text?.explanation,25) || !Array.isArray(text.options)
        || text.options.length!==4 || text.options.some(option=>!usable(option,2))
        || new Set(text.options.map(option=>option.trim().toLowerCase())).size!==4) throw new Error('invalid_translation');
    }
    if (!/[\u0900-\u097F]/.test(item.hi.question+item.hi.explanation)) throw new Error('missing_hindi');
    return {id:index+1,en:{question:item.en.question.trim(),options:item.en.options.map(x=>x.trim())},
      hi:{question:item.hi.question.trim(),options:item.hi.options.map(x=>x.trim())},answer:item.answer,
      explanationEn:item.en.explanation.trim(),explanationHi:item.hi.explanation.trim(),
      sourceUrl:evidence[item.evidence].url,sourceTitle:evidence[item.evidence].title||'News source',
      sourcePublishedOn:evidence[item.evidence].publishedOn};
  });
}
Deno.serve(async request => {
  if (request.method!=='POST') return json({error:'Method not allowed'},405);
  if (!env('EDITORIAL_CRON_SECRET') || request.headers.get('x-editorial-cron')!==env('EDITORIAL_CRON_SECRET')) return json({error:'Unauthorized'},401);
  if (!hasGeminiKey('current-affairs-daily')) return json({status:'unavailable',reason:'GEMINI_LEARNING_API_KEY / legacy GEMINI_VOICE_API_KEY missing'},503);
  const db=client();
  const {data:claim,error:claimError}=await db.rpc('claim_current_affairs');
  if (claimError) return json({error:'Claim failed'},500);
  if (!claim?.claimed) return json({status:claim?.status||'already_processed',day:claim?.day});
  let failure='generation_failed';
  try {
    const evidence=await fetchNewsEvidence(claim.day);
    if (evidence.length<10) throw new Error('insufficient_verified_news');
    const model=env('GEMINI_CURRENT_AFFAIRS_MODEL')||'gemini-3.1-flash-lite';
    if (!/^gemini-[\w.-]+$/.test(model)) throw new Error('invalid_model');
    const facts=evidence.map((item,index)=>({index,fact:item.fact}));
    const prompt=`Create EXACTLY 10 distinct, exam and daily-life useful current affairs multiple-choice questions for Indian learners, day ${claim.day} (Asia/Kolkata). Prefer facts useful for competitive exams or practical understanding, not local curiosities, district case counts, isolated local litigation, sports team investments, celebrity news, opinion columns or trivia. Aim for at least 5 India-wide policy/economy/civic questions, 2 science/technology/environment questions, and up to 2 global affairs questions. Use exactly 10 DIFFERENT numbered source reports from the evidence below, one per question. Do not pick two reports about the same story or topic. Only ask facts directly supported by the report. Publication date is NOT event date. No invented dates, figures, claims or answers. Each question has four plausible but unambiguous options. Write the SAME question and SAME ordered answers in English and natural Devanagari Hindi. The answer index must be identical. Give a helpful 1-2 sentence explanation in BOTH languages, grounded in the cited fact. Avoid duplicate topics or paraphrased repeat questions, including these recent questions: ${JSON.stringify(claim.recentQuestions||[])}. Output JSON only as {"questions":[{"evidence":0,"en":{"question":"...","options":["...","...","...","..."],"explanation":"..."},"hi":{"question":"...","options":["...","...","...","..."],"explanation":"..."},"answer":0}]}. Evidence: ${JSON.stringify(facts)}`;
    const response=await routedGeminiFetch('current-affairs-daily',model,
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{
        method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(90000),
        body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json',
          responseJsonSchema:{type:'object',properties:{questions:{type:'array',minItems:10,maxItems:10,items:{type:'object',
            properties:{evidence:{type:'integer'},en:{type:'object',properties:{question:{type:'string'},options:{type:'array',items:{type:'string'}},explanation:{type:'string'}},required:['question','options','explanation']},
              hi:{type:'object',properties:{question:{type:'string'},options:{type:'array',items:{type:'string'}},explanation:{type:'string'}},required:['question','options','explanation']},answer:{type:'integer'}},required:['evidence','en','hi','answer']}}},required:['questions']},
          maxOutputTokens:8192,temperature:0.2}}),
      });
    if (!response.ok) throw new Error(`gemini_http_${response.status}`);
    const result=await response.json();
    const raw=result.candidates?.[0]?.content?.parts?.filter((p: {thought?:boolean})=>!p.thought).map((p: {text?:string})=>p.text||'').join('');
    const parsed=JSON.parse(raw||'{}');
    const questions=validate(parsed.questions,evidence);
    const {data:done,error:doneError}=await db.rpc('finish_current_affairs',{claim_id:claim.claimId,published_questions:questions});
    if (doneError || !done) throw new Error('publication_failed');
    return json({status:'ready',day:claim.day,count:questions.length});
  } catch(error) {
    failure=error instanceof Error ? error.message.slice(0,100) : failure;
    console.error('Current affairs generation failed:',failure);
    await db.rpc('finish_current_affairs',{claim_id:claim.claimId,published_questions:null,failure_code:failure});
    return json({status:'retry_scheduled',reason:failure},503);
  }
});
