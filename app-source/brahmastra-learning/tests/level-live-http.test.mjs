// Mock HTTP responses only; no live Supabase calls and no real identities.
import assert from 'node:assert/strict';
import {runPilot,validateConfig} from './level-live-http.mjs';
const role=r=>Buffer.from(JSON.stringify({role:r})).toString('base64url');
const plan=[['mcq',4,2],['fill',3,2],['find_mistake',2,1],['correction',2,1],['arrangement',2,1],['vocabulary',2,1],['matching',1,0],['transformation',1,1],['reading',2,1],['sentence_creation',1,0]];
const accounts=Array.from({length:100},(_,i)=>({id:'mock-'+i,email:'pilot-'+i+'@example.invalid',accessToken:'x.'+role('authenticated')+'.'+i,language:['en','hi','both'][i%3],startLevel:1}));
const c={origin:'https://pilot.example.invalid',publishableKey:'sb_publishable_mock',accounts,keys:{}};
const states=new Map(accounts.map(a=>[a.id,{level:1,round:0,attempt:null}]));
function begin(a,s){
 if(s.attempt&&!s.attempt.finished)return s.attempt;
 const items=[];
 for(const [format,n,en] of plan)for(let i=0;i<n;i++){
  const id=[a.id,s.level,s.round,format,i].join(':');
  c.keys[id]={correct:'right',incorrect:'wrong'};
  items.push({id,format,language:a.language==='both'?(i<en?'en':'hi'):a.language});
 }
 return s.attempt={id:a.id+':'+s.level+':'+s.round,language:a.language,items,answers:{},finished:false};
}
const fetcher=async(url,opts)=>{
 const a=accounts.find(a=>'Bearer '+a.accessToken===opts.headers.Authorization);assert(a);
 const s=states.get(a.id);const path=new URL(url).pathname;const b=opts.body?JSON.parse(opts.body):{};
 const reply=(v,status=200)=>new Response(JSON.stringify(v),{status});
 if(path==='/auth/v1/user')return reply({id:a.id,email:a.email});
 if(path.endsWith('/level_overview'))return reply({level:s.level,ready:true,attempt:s.attempt});
 if(path.endsWith('/begin_level'))return reply({level:s.level,ready:true,attempt:begin(a,s)});
 if(path.endsWith('/answer_level')){
  if(s.attempt?.id!==b.attempt_id)return reply({message:'No active level'},400);
  const value=s.attempt.answers[b.question_id]??={correct:b.response.value==='right'};
  return reply(value);
 }
 if(path.endsWith('/submit_level')){
  const t=s.attempt;t.finished=true;t.score=Object.values(t.answers).filter(x=>x.correct).length;
  t.passed=t.score>=16&&(a.language!=='both'||['en','hi'].every(l=>t.items.filter(x=>x.language===l&&t.answers[x.id]?.correct).length>=8));
  if(t.passed){s.level++;s.round=0;s.attempt=null;}else s.round++;
  return reply({level:s.level,ready:true,attempt:s.attempt});
 }
 throw Error('unexpected mock endpoint');
};
validateConfig(c,c.origin);
assert.throws(()=>validateConfig({...c,origin:'https://qeedwvuunpunuocjhiyz.supabase.co'},'https://qeedwvuunpunuocjhiyz.supabase.co'),/production/);
assert.throws(()=>validateConfig({...c,publishableKey:'x.'+role('service_role')+'.x'},c.origin),/publishable/);
const report=await runPilot(c,{fetcher});
assert.equal(report.passed,true);assert.equal(report.successful,100);assert.equal(report.metrics.find(x=>x.operation==='answer').requests,6000);
console.log('PASS: mock HTTP pilot harness; 100 distinct mock accounts, 6000 mocked answers, ownership, retry history, idempotency, progression and credential guards. NOT a live test.');
