import {createClient} from 'npm:@supabase/supabase-js@2.95.3';
import {mathTopics,hashSeed,replayMathRound,recentMathKeys,type MathConfig} from '../_shared/math-engine.ts';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});
const config=(r:any):MathConfig=>({id:r.id,day:r.day,mode:r.mode,topic:r.topic,level:r.level,duration:r.duration,seed:Number(r.seed),...(r.engine_version===3?{version:3 as const,recentKeys:recentMathKeys(r.recent_question_keys)}:{})});
const day=()=>{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>parts.find(p=>p.type===k)?.value).join('-');};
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
   const {data,error}=await db.rpc(body.version===3?'math_start_round_v3':'math_start_round',{p_user:user.id,p_mode:mode,p_topic:topic,p_level:level,p_duration:duration,p_seed:seed,p_day:date});
   const row=Array.isArray(data)?data[0]:data;
   if(error||!row?.id)return json({error:'Round unavailable'},503);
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
