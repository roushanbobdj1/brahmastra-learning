import {allowsBrowserOrigin} from '../supabase/functions/_shared/browser-origin.ts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const root=new URL('../supabase/functions/',import.meta.url);
// Exercise the actual handlers with a fake provider and RPC boundary. No live calls or secrets.
async function handler(path,{jobs=[],plan=[],provider,editorial=false,model,news=[]}={}) {
  let serve; const calls=[]; const requests=[];
  const env={SUPABASE_URL:'https://unit.test',SUPABASE_SERVICE_ROLE_KEY:'test',EDITORIAL_CRON_SECRET:'test-secret',GEMINI_API_KEY:'test'};
  if(model) env.GEMINI_EDITORIAL_MODEL=model;
  const rpc=(name,args)=>{
    calls.push({name,args});
    let data=null;
    if(name==='claim_smart_practice') data=jobs[0]??null;
    if(name==='finish_smart_practice') data={accepted:args.drafts.length};
    if(name==='reserve_editorial_run') data={id:'run',day:'2026-12-15',settings:{counts:{},auto_language:true},recent:[],coverage:[]};
    if(name==='plan_editorial_run') data={jobs:plan,coverage:[]};
    if(name==='unassigned_daily_inventory') data={words:24,knowledge:12,recent_words:[],article_titles:[]};
    if(name==='finish_adaptive_editorial_run') data=args.candidates.length;
    if(name==='prepare_shared_edition') data={quiz:10,knowledge:6,words:10};
    const value=Promise.resolve({data,error:null}); value.abortSignal=()=>value; return value;
  };
  const createClient=()=>({rpc});
  const fetch=async (url,init)=>{const body=JSON.parse(init.body);requests.push({url,body});return provider(url,body,requests.length);};
  const Deno={env:{get:key=>env[key]},serve:callback=>{serve=callback;}};
  const thinking=()=>({thinkingConfig:{thinkingLevel:'low'}});
  let source=await readFile(new URL(path,root),'utf8');
  source=source.replace(/^import .*;\n/gm,'');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
  new Function('allowsBrowserOrigin','Deno','createClient','routedGeminiFetch','hasGeminiKey','assessmentThinking','fetchNewsEvidence',code)(allowsBrowserOrigin,Deno,createClient,async (_feature,_model,url,init)=>fetch(url,init),()=>true,thinking,async()=>news);
  const response=await serve(new Request('https://unit.test',{method:'POST',headers:{'x-editorial-cron':'test-secret'},body:'{}'}));
  return {response:await response.json(),status:response.status,calls,requests};
}
const candidate=value=>Response.json({candidates:[{content:{parts:[{text:JSON.stringify(value)}]}}]});
const question={policy_version:3,curriculum_day:1,skill:'greetings',type:'mcq',language:'en',prompt:'You greet a new colleague at 9 a.m. Which phrase fits?',
 options:['Good morning','Good night','Goodbye','See you later'],answer:0,sequence:[],pairs:[],explanation:'Good morning fits because you are greeting someone at the beginning of the day.',revision:'Use morning greetings before noon.',learning_note:'Match the greeting to the time. For example, start an evening visit with Good evening.'};
const job={id:'job',day:'2026-12-15',step:1,language:'en',level:'Beginner',needed:1,minimumMcq:1,dayLimit:1,examples:[]};
const idle=await handler('practice-generator/index.ts',{provider:()=>{throw new Error('No calls when bank sufficient');}});
assert.equal(idle.requests.length,0);
const practice=await handler('practice-generator/index.ts',{jobs:[{...job,phase:'generate'}],provider:()=>candidate([question])});
assert.equal(practice.response.status,'pending_review');
assert.equal(practice.requests.length,1);
assert.equal(practice.calls.find(c=>c.name==='stage_smart_practice').args.candidates.length,1);
assert.match(practice.requests[0].body.contents[0].parts[0].text,/ONE explicit task/);
const childish=await handler('practice-generator/index.ts',{jobs:[{...job,phase:'generate'}],provider:()=>candidate([{...question,prompt:'Choose the capital letter that matches a.'}])});
assert.equal(childish.calls.find(c=>c.name==='stage_smart_practice').args.candidates.length,0);
const missingNote=await handler('practice-generator/index.ts',{jobs:[{...job,phase:'generate'}],provider:()=>candidate([{...question,learning_note:''}])});
assert.equal(missingNote.calls.find(c=>c.name==='stage_smart_practice').args.candidates.length,0);
const limited=await handler('practice-generator/index.ts',{jobs:[{...job,phase:'review',drafts:[question]}],provider:()=>Response.json({}, {status:429})});
assert.equal(limited.calls.filter(c=>c.name==='finish_smart_practice').length,0,'Never publish on review failure');
assert.equal(limited.calls.find(c=>c.name==='stage_smart_practice').args.failure_code,'gemini_http_429');
const reviewed=await handler('practice-generator/index.ts',{jobs:[{...job,phase:'review',drafts:[question]}],provider:()=>candidate({reviews:[{index:0,approved:true,answer:0,sequence:[],pairs:[]}]})});
assert.equal(reviewed.calls.find(c=>c.name==='finish_smart_practice').args.drafts.length,1);
const rejected=await handler('practice-generator/index.ts',{jobs:[{...job,phase:'review',drafts:[question]}],provider:()=>candidate({reviews:[]})});
assert.equal(rejected.calls.find(c=>c.name==='finish_smart_practice').args.drafts.length,0);


// Regression: reviewer must independently agree with the proposed answer.
const wrongReview=await handler('practice-generator/index.ts',{jobs:[{...job,phase:'review',drafts:[question]}],provider:()=>candidate({reviews:[{index:0,approved:true,answer:1,sequence:[],pairs:[]}]})});
assert.equal(wrongReview.calls.find(c=>c.name==='finish_smart_practice').args.drafts.length,0);
const duplicateReview=await handler('practice-generator/index.ts',{jobs:[{...job,phase:'review',drafts:[question]}],provider:()=>candidate({reviews:[{index:0,approved:true,answer:0,sequence:[],pairs:[]},{index:0,approved:true,answer:0,sequence:[],pairs:[]}]})});
assert.equal(duplicateReview.calls.filter(c=>c.name==='finish_smart_practice').length,0);
for(const bad of [
 {...question,options:['Good morning','Good morning!','Goodbye','See you later']},
 {...question,revision:'सुबह के अभिवादन का अभ्यास करें।'},
 {...question,explanation:'Option 1 is correct because it is a greeting used in the morning.'},
 {...question,options:['Good morning','नमस्ते','Goodbye','See you later']},
 {...question,learning_note:'Match the greeting to the time (समय).'}
]){
 const result=await handler('practice-generator/index.ts',{jobs:[{...job,phase:'generate'}],provider:()=>candidate([bad])});
 assert.equal(result.calls.find(c=>c.name==='stage_smart_practice').args.candidates.length,0);
}
const later={...job,step:20,level:'Foundation',dayLimit:10};
const translate={...question,type:'translation',prompt:'Translate into Hindi: I read books every day.',options:['मैं रोज़ पुस्तकें पढ़ता हूँ।','मैं रोज़ खेलता हूँ।','वह पुस्तक पढ़ती है।','हम पुस्तक खरीदते हैं।'],explanation:'This sentence describes a repeated reading habit in the present tense.'};
const validTranslation=await handler('practice-generator/index.ts',{jobs:[{...later,phase:'generate'}],provider:()=>candidate([translate])});
assert.equal(validTranslation.calls.find(c=>c.name==='stage_smart_practice').args.candidates.length,1);
const reverse=await handler('practice-generator/index.ts',{jobs:[{...later,phase:'generate'}],provider:()=>candidate([{...translate,prompt:'Translate into English: I read books every day.'}])});
assert.equal(reverse.calls.find(c=>c.name==='stage_smart_practice').args.candidates.length,0);
const order={...question,type:'arrangement',prompt:'Arrange the words into a natural sentence describing a habit.',options:[],answer:-1,sequence:['I','read','books','daily.'],explanation:'The subject comes first, followed by the verb, object and time phrase.'};
const arrange=await handler('practice-generator/index.ts',{jobs:[{...later,phase:'review',drafts:[order]}],provider:()=>candidate({reviews:[{index:0,approved:true,answer:-1,sequence:['I','read','books','daily.'],pairs:[]}]})});
assert.equal(arrange.calls.find(c=>c.name==='finish_smart_practice').args.drafts.length,1);
const badOrder=await handler('practice-generator/index.ts',{jobs:[{...later,phase:'review',drafts:[order]}],provider:()=>candidate({reviews:[{index:0,approved:true,answer:-1,sequence:['read','I','books','daily.'],pairs:[]}]})});
assert.equal(badOrder.calls.find(c=>c.name==='finish_smart_practice').args.drafts.length,0);
const match={...question,type:'matching',prompt:'Match each word to its correct definition.',options:[],answer:-1,pairs:[{left:'book',right:'written work'},{left:'chair',right:'seat'},{left:'river',right:'flowing water'}],explanation:'Each noun is paired with its meaning according to its ordinary use.'};
const matching=await handler('practice-generator/index.ts',{jobs:[{...later,phase:'review',drafts:[match]}],provider:()=>candidate({reviews:[{index:0,approved:true,answer:-1,sequence:[],pairs:[...match.pairs].reverse()}]})});
assert.equal(matching.calls.find(c=>c.name==='finish_smart_practice').args.drafts.length,1);
const badMatching=await handler('practice-generator/index.ts',{jobs:[{...later,phase:'review',drafts:[match]}],provider:()=>candidate({reviews:[{index:0,approved:true,answer:-1,sequence:[],pairs:[{left:'book',right:'seat'},{left:'chair',right:'written work'},{left:'river',right:'flowing water'}]}]})});
assert.equal(badMatching.calls.find(c=>c.name==='finish_smart_practice').args.drafts.length,0);
console.log('PASS practice quality: language, duplicate options, translation direction and independent solution agreement.');

const editorial=await handler('editorial-ai/index.ts',{model:'gemini-3.6-flash',plan:[{category:'gk',count:1,levels:[]}],
 provider:(_url,_body,n)=>n===1 ? Response.json({}, {status:429}) : candidate([{prompt:'Which is the largest ocean?',options:['Pacific','Arctic','Indian','Atlantic'],answer:0,explanation:'The Pacific is the largest ocean.',topic:'World geography',level:'Beginner'}])});
assert.equal(editorial.status,429,'Explicit provider throttling is surfaced without fallback');
assert.equal(editorial.requests.length,1,'429 must not trigger model fallback');
assert.equal(editorial.calls.find(c=>c.name==='finish_adaptive_editorial_run').args.candidates.length,0);

const current=await handler('editorial-ai/index.ts',{plan:[{category:'current',count:1,levels:[]}],provider:(_url,body)=>{
 if(body.tools) return Response.json({candidates:[{content:{parts:[{text:'No verified facts found.'}]},groundingMetadata:{groundingChunks:[],groundingSupports:[]}}]});
 throw new Error('Must not generate unsourced current affairs');
}});
assert.equal(current.calls.find(c=>c.name==='finish_adaptive_editorial_run').args.candidates.length,0);
assert.equal(current.response.incomplete,true);
assert.ok(current.calls.find(c=>c.name==='finish_adaptive_editorial_run').args.report.reasons.some(r=>r.code==='insufficient_cited_questions'));
console.log('PASS provider handlers: staged practice review, no quota fallback, and rejection of unsourced news.');

const sourced=await handler('editorial-ai/index.ts',{plan:[{category:'current',count:1,levels:[]}],
 news:[{fact:'BBC News published this report on 2026-12-14: A university launched a new telescope.',url:'https://www.bbc.com/news/articles/test',title:'BBC News: Telescope',dateBasis:'publication',publishedOn:'2026-12-14'}],
 provider:(_url,body)=>body.tools ? Response.json({}, {status:429}) : candidate([{prompt:'According to the published report, what did the university launch?',options:['Telescope','Road','Bridge','Port'],answer:0,explanation:'The cited report describes a new telescope.',topic:'Science and technology',level:'Beginner',eventDate:'2026-12-14',evidence:0}])});
const sourceItem=sourced.calls.find(c=>c.name==='finish_adaptive_editorial_run').args.candidates[0].data;
assert.equal(sourceItem.dateBasis,'publication');
assert.match(sourceItem.source,/bbc.com/);
assert.equal(sourceItem.sourcePublishedAt,'2026-12-14');
assert.equal(sourced.requests.filter(r=>r.body.tools).length,0,'Scheduled news must not depend on Search quota when publisher evidence is ready');
console.log('PASS publisher-first news generation with publication-date provenance.');

const legacyOrigin='https://roushanbobdj1.github.io', liveOrigin='https://webbuildix.online';
assert.ok(allowsBrowserOrigin(liveOrigin,legacyOrigin));
assert.ok(allowsBrowserOrigin(liveOrigin,liveOrigin+'/'));
assert.equal(allowsBrowserOrigin(legacyOrigin,liveOrigin),false);
assert.equal(allowsBrowserOrigin(liveOrigin+'.invalid',legacyOrigin),false);
assert.equal(allowsBrowserOrigin('null','null'),false);
const config=await readFile(new URL('../config.toml',root),'utf8');
assert.match(config,/\[functions\.level-bank-review\]\s*verify_jwt\s*=\s*false/);
const reviewSource=(await readFile(new URL('level-bank-review/index.ts',root),'utf8')).replace(/^import .*;\n/gm,'').replace('export function checkedVerdicts','function checkedVerdicts');
const reviewCode=ts.transpileModule(reviewSource,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
let reviewHandler,claims=0,secret='';
const cronEnv={env:{get:k=>k==='EDITORIAL_CRON_SECRET'?secret:''},serve:fn=>{reviewHandler=fn;}};
new Function('Deno','createClient',reviewCode)(cronEnv,()=>({rpc:async()=>{claims++;return {data:null};}}));
const reviewRequest=token=>reviewHandler(new Request('https://unit.test',{method:'POST',headers:{'x-editorial-cron':token}}));
assert.equal((await reviewRequest('')).status,401);
secret='fixture';
assert.equal((await reviewRequest('incorrect')).status,401);
assert.equal(claims,0);
assert.equal((await reviewRequest(secret)).status,200);
assert.equal(claims,1);
console.log('PASS origin allowlist and authenticated review scheduling');
