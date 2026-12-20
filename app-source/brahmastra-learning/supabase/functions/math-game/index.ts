import {createClient} from 'npm:@supabase/supabase-js@2.95.3';
import {mathTopics,hashSeed,replayMathRound,recentMathKeys,nextMathQuestion,mathQuestionKey,mathRecipeQuestion,roundLimit,clampLevel,type MathRecipe,type MathConfig} from '../_shared/math-engine.ts';
import {routedGeminiFetch,hasGeminiKey} from '../_shared/gemini-router.ts';
import {assessmentThinking} from '../_shared/gemini-usage.ts';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});
const config=(r:any):MathConfig=>({id:r.id,day:r.day,mode:r.mode,topic:r.topic,level:r.level,duration:r.duration,seed:Number(r.seed),...(r.engine_version===3?{version:(Array.isArray(r.api_recipes)&&r.api_recipes.length?4:3) as 3|4,recentKeys:recentMathKeys(r.recent_question_keys),apiRecipes:Array.isArray(r.api_recipes)?r.api_recipes:[]}:{})});
const day=()=>{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>parts.find(p=>p.type===k)?.value).join('-');};
// Probe deterministic generation first; Gemini is never called for normal fresh rounds.
function exhausted(cfg:MathConfig){
 if(cfg.mode==='daily')return null;
 const seen=new Set<string>(),history=new Set(recentMathKeys(cfg.recentKeys));
 for(let i=0;i<(cfg.mode==='rapid'?Math.min(roundLimit(cfg.mode),Math.ceil(cfg.duration/2)):roundLimit(cfg.mode));i++){
  const prior=new Set(seen),q=nextMathQuestion(cfg,i,i,seen),key=mathQuestionKey(q);
  if(history.has(key)||prior.has(key))return {topic:q.topic,level:cfg.mode==='survival'?clampLevel(cfg.level+Math.floor(i/5)):cfg.level,example:q.prompt};
 }
 return null;
}
async function apiRecipes(cfg:MathConfig,need:{topic:string;level:number;example:string}):Promise<MathRecipe[]>{
 const model=Deno.env.get('GEMINI_PRACTICE_MODEL')||'gemini-3.1-flash-lite';
 if(!/^gemini-[a-zA-Z0-9._-]{1,72}$/.test(model))return [];
 const rules='Return JSON object {"recipes":[{"topic":"'+need.topic+'","level":'+need.level+',"values":[integer,...]}]}. Generate 20 diverse original age-appropriate math operand recipes for the requested topic, not text questions or answers. Values schema: addition/subtraction/multiplication/tables/HCF/LCM [a,b]; division [divisor,quotient]; squares/cubes/roots/cubeRoots [base]; percentage [integer percent,base]; fraction [numerator,denominator] with integer percent; decimal [integer percent]; simplification [a,b,c]; approximation [number,nearest multiple]; divisibility [divisor,quotient]; series [start,difference,increase]; profitLoss [cost,integer percent,1 for profit or 0 for loss]; ratio [a,b,multiplier]; average [a,b,c] with integer mean; work [a,b,multiplier]; speed [speed,hours,1 for speed or 0 for distance]; remainder [divisor,quotient,remainder]. Keep numbers modest for level 0 and grow by level up to 4. Avoid the repeated example: '+need.example+'. Only use nonnegative integers; answers must be integers. No markdown.';
 const res=await routedGeminiFetch('math-fallback',model,'https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(2500),body:JSON.stringify({contents:[{parts:[{text:rules}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:1800,...assessmentThinking(model)}})});
 if(!res.ok)return [];
 const payload=await res.json(),raw=payload?.candidates?.[0]?.content?.parts?.map((p:any)=>p.text??'').join('');
 if(typeof raw!=='string'||raw.length>16000)return [];
 const parsed=JSON.parse(raw);
 if(!Array.isArray(parsed.recipes))return [];
 const history=new Set(cfg.recentKeys??[]),keys=new Set<string>(),out:MathRecipe[]=[];
 for(const candidate of parsed.recipes.slice(0,20)){
  if(!candidate||candidate.topic!==need.topic||candidate.level!==need.level)continue;
  const r:MathRecipe={topic:candidate.topic,level:candidate.level,values:candidate.values};
  const q=mathRecipeQuestion(r);if(!q)continue;
  const key=mathQuestionKey(q);if(history.has(key)||keys.has(key))continue;
  keys.add(key);out.push(r);
 }
 return out;
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 try{
  const jwt=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if(!jwt)return json({error:'Sign in required'},401);
  const url=Deno.env.get('SUPABASE_URL')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!,service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await auth.auth.getUser(jwt);
  if(authError||!user)return json({error:'Invalid session'},401);
  const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const payload=await req.text();if(payload.length>12000)return json({error:'Request too large'},413);
  const body=JSON.parse(payload);
  if(body.action==='start'){
   const {mode,topic,level,duration}=body;
   const entry=mathTopics.find(t=>t[0]===topic);
   if(!['rapid','mental','record','survival','memory','daily'].includes(mode)||!entry||!Number.isInteger(level)||level<entry[4]||level>4||
    (mode==='rapid'?![30,60,120].includes(duration):duration!==0)||
    (mode==='daily'&&(level!==2||topic!=='mixed'))||
    (mode==='memory'&&!['tables','squares','cubes','roots','cubeRoots'].includes(topic)))return json({error:'Invalid round settings'},400);
   const date=day(),seed=mode==='daily'?hashSeed('math-daily-v2:'+date):crypto.getRandomValues(new Uint32Array(1))[0];
   const {data,error}=await db.rpc((body.version===3||body.version===4)?'math_start_round_v3':'math_start_round',{p_user:user.id,p_mode:mode,p_topic:topic,p_level:level,p_duration:duration,p_seed:seed,p_day:date});
   const row=Array.isArray(data)?data[0]:data;
   if(error||!row?.id)return json({error:'Round unavailable'},503);
   if(body.version===4&&hasGeminiKey('math-fallback')){
    try{
     const cfg=config(row),need=exhausted(cfg);
     if(need){
      const {data:allowed,error:reserveError}=await db.rpc('math_reserve_api_fallback',{p_user:user.id,p_id:row.id});
      if(!reserveError&&allowed===true){
       const recipes=await apiRecipes(cfg,need);
       if(recipes.length){
        const {data:updated,error:writeError}=await db.from('math_rounds').update({api_recipes:recipes}).eq('id',row.id).eq('user_id',user.id).is('finished_at',null).select('*').maybeSingle();
        if(!writeError&&updated)return json({config:config(updated)});
       }
      }
     }
    }catch{/* Quota, API, network or invalid recipes: deterministic fallback stays playable. */}
   }
   return json({config:config(row)});
  }
  if(body.action==='finish'){
   if(typeof body.id!=='string'||!/^[0-9a-f-]{36}$/i.test(body.id)||!Array.isArray(body.answers)||body.answers.length>200)return json({error:'Invalid round'},400);
   const {data:r,error}=await db.from('math_rounds').select('*').eq('id',body.id).eq('user_id',user.id).maybeSingle();
   if(error||!r)return json({error:'Round not found'},404);
   if(r.finished_at)return json({attempt:r.result});
   const seconds=(Date.now()-Date.parse(r.started_at))/1000;
   if(seconds>3600||(r.mode==='rapid'&&seconds>r.duration+20)||seconds<Math.max(0,body.answers.length*.15-1))return json({error:'Round expired or timing invalid'},400);
   const result=replayMathRound(config(r),body.answers,seconds);
   if(!result)return json({error:'Invalid answer transcript'},400);
   const {data,error:saveError}=await db.rpc('math_finish_round',{p_user:user.id,p_id:r.id,p_result:result});
   return saveError?json({error:'Could not save round'},503):json({attempt:data});
  }
  return json({error:'Unknown action'},400);
 }catch(e){console.error('Math request failed',e instanceof Error?e.message:'unknown');return json({error:'Math request failed'},400);}
});
