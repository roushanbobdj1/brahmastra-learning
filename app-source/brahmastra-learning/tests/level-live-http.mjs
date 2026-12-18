// Authenticated HTTP pilot runner. Never creates users, changes gates, uses
// service-role credentials or points at the production project. Inputs are
// operator-provisioned disposable pilot accounts and independently known keys.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
const mix={mcq:4,fill:3,find_mistake:2,correction:2,arrangement:2,vocabulary:2,matching:1,transformation:1,reading:2,sentence_creation:1};
const jwtRole=token=>{try{return JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString()).role;}catch{return null;}};
export function validateConfig(c,allowed){
 const url=new URL(c.origin);
 assert(url.protocol==='https:'&&url.origin===c.origin&&url.origin===allowed,'explicit HTTPS pilot origin required');
 assert(!url.hostname.includes('qeedwvuunpunuocjhiyz')&&!/(^|\.)webbuildix\.online$/.test(url.hostname),'production origin prohibited');
 assert(typeof c.publishableKey==='string'&&(c.publishableKey.startsWith('sb_publishable_')||jwtRole(c.publishableKey)==='anon'),'publishable/anon key required; never use service role');
 assert(Array.isArray(c.accounts)&&c.accounts.length===100,'exactly 100 dedicated accounts required');
 const distinct=new Set(), tokens=new Set(), modes=new Set();
 for(const a of c.accounts){
  assert(typeof a.id==='string'&&a.id.length>0&&!distinct.has(a.id),'distinct account ids required');distinct.add(a.id);
  assert(typeof a.email==='string'&&/^pilot-[a-z0-9._-]+@[^@]+$/i.test(a.email),'dedicated pilot account email prefix required');
  assert(typeof a.accessToken==='string'&&jwtRole(a.accessToken)==='authenticated'&&!tokens.has(a.accessToken),'unique authenticated token required');tokens.add(a.accessToken);
  assert(['en','hi','both'].includes(a.language)&&Number.isInteger(a.startLevel)&&a.startLevel>0,'valid plan and starting level required');modes.add(a.language);
 }
 assert(modes.size===3,'English, Hindi and Both must be represented');
 assert(c.keys&&typeof c.keys==='object','independently prepared answer keys required');
 return c;
}
function checkAttempt(state,a,level){
 assert.equal(state.level,level,'wrong current level');
 assert.equal(state.ready,true,'level not ready');
 const t=state.attempt;assert(t&&!t.finished&&t.id&&t.language===a.language,'active attempt required');
 assert.equal(t.items.length,20,'incorrect item count');
 assert.equal(new Set(t.items.map(i=>i.id)).size,20,'duplicate item ids');
 assert.deepEqual(Object.fromEntries(Object.keys(mix).map(k=>[k,t.items.filter(i=>i.format===k).length])),mix);
 assert(t.items.every(i=>!('solution'in i)&&!('explanation'in i)&&!('rule'in i)&&!('answer_key'in i)),'answer leakage');
 if(a.language==='both'){for(const l of ['en','hi'])assert.equal(t.items.filter(i=>i.language===l).length,10);}
 else assert(t.items.every(i=>i.language===a.language),'wrong assigned language');
 return t;
}
export async function runPilot(config,{fetcher=fetch}={}){
 validateConfig(config,config.origin);
 const samples=new Map(),errors={http:0,grading:0,progression:0,security:0};let successes=0;
 const record=(op,start)=>{let xs=samples.get(op);if(!xs)samples.set(op,xs=[]);xs.push(performance.now()-start);};
 async function request(a,op,path,body,expectDenied=false){
  const start=performance.now();let response;
  try{
   response=await fetcher(config.origin+path,{method:body===undefined?'GET':'POST',redirect:'error',
    headers:{apikey:config.publishableKey,Authorization:'Bearer '+a.accessToken,'Content-Type':'application/json'},
    ...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(30000)});
   if(expectDenied){
    // PostgREST raised exceptions may be HTTP 400 instead of 403.
    if(response.ok||![400,401,403,404].includes(response.status)){errors.security++;throw Error('ownership check failed');}
    return;
   }
   if(!response.ok){errors.http++;throw Error('request failed');}
   return await response.json();
  }catch(e){if(!response)errors.http++;throw e;}finally{record(op,start);}
 }
 const rpc=(a,op,name,body={})=>request(a,op,'/rest/v1/rpc/'+name,body);
 const started=performance.now();
 // Complete identity checks for every account before any mutation.
 await Promise.all(config.accounts.map(async a=>{
  const u=await request(a,'auth','/auth/v1/user');assert(u.id===a.id&&u.email===a.email,'pilot identity mismatch');
 }));
 await Promise.all(config.accounts.map(async a=>{
  const overview=await rpc(a,'overview','level_overview');
  assert.equal(overview.level,a.startLevel);assert.equal(overview.attempt,null,'require fresh disposable learner');
 }));
 const first=await Promise.all(config.accounts.map(async a=>checkAttempt(await rpc(a,'begin','begin_level'),a,a.startLevel)));
 // Cross-account ownership checks must not mutate a peer's attempt.
 await Promise.all(config.accounts.map((a,i)=>{const peer=first[(i+1)%first.length];return request(a,'ownership','/rest/v1/rpc/answer_level',{attempt_id:peer.id,question_id:peer.items[0].id,response:{value:'invalid pilot answer'}},true);}));
 const outcomes=await Promise.allSettled(config.accounts.map(async(a,i)=>{
  let t=first[i];const seen=new Set();
  for(let round=0;round<3;round++){
   assert(t.items.every(x=>!seen.has(x.id)),'retry before exhaustion repeated question');
   t.items.forEach(x=>seen.add(x.id));
   const per={en:0,hi:0};let score=0;
   for(const item of t.items){
    const max=a.language==='both'?(round===2?8:item.language==='en'?10:6):(round===2?16:15);
    const good=++per[item.language]<=max;const key=config.keys[item.id];assert(key&&'correct'in key&&'incorrect'in key,'known key missing for pilot item');
    const args={attempt_id:t.id,question_id:item.id,response:{value:good?key.correct:key.incorrect}};
    const result=await rpc(a,'answer','answer_level',args);
    if(result.correct!==good){errors.grading++;throw Error('grading mismatch');}
    score+=Number(result.correct);
    if(round===0&&score===1&&per[item.language]===1){
     const repeat=await rpc(a,'idempotency','answer_level',{...args,response:{value:good?key.incorrect:key.correct}});
     if(repeat.correct!==result.correct){errors.grading++;throw Error('answer not immutable');}
    }
   }
   const next=await rpc(a,'submit','submit_level',{attempt_id:t.id});
   if(next.level!==a.startLevel+(round===2?1:0)){errors.progression++;throw Error('progression mismatch');}
   if(round<2){
    assert.equal(next.attempt.score,score);assert.equal(next.attempt.passed,false);
    t=checkAttempt(await rpc(a,'retry','begin_level'),a,a.startLevel);
   }else{
    checkAttempt(await rpc(a,'next','begin_level'),a,a.startLevel+1);
   }
  }
  successes++;
 }));
 const percentile=(x,p)=>Math.round([...x].sort((a,b)=>a-b)[Math.ceil(x.length*p)-1]);
 return {accounts:100,successful:successes,failed:outcomes.filter(x=>x.status==='rejected').length,errors,
  seconds:Number(((performance.now()-started)/1000).toFixed(2)),
  metrics:[...samples].map(([operation,x])=>({operation,requests:x.length,p50_ms:percentile(x,.5),p95_ms:percentile(x,.95),max_ms:Math.round(Math.max(...x))})),
  passed:successes===100&&Object.values(errors).every(x=>x===0)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  assert.equal(process.env.LEVEL_PILOT_CONFIRM,'isolated-test-accounts-only','explicit pilot confirmation required');
  assert(process.env.LEVEL_PILOT_CONFIG,'configuration file path required');
  const c=validateConfig(JSON.parse(await readFile(process.env.LEVEL_PILOT_CONFIG,'utf8')),process.env.LEVEL_PILOT_ALLOWED_ORIGIN);
  const report=await runPilot(c);console.log(JSON.stringify(report,null,2));if(!report.passed)process.exitCode=1;
 }catch{console.error('Pilot aborted: configuration, identity, preflight or network check failed. No pass recorded; inspect staging safely and clean up all test accounts.');process.exitCode=1;}
}
