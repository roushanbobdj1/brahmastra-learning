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
    if(name==='reserve_practice_generation') data={day:'2026-12-15',jobs};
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
  new Function('Deno','createClient','routedGeminiFetch','hasGeminiKey','assessmentThinking','fetchNewsEvidence',code)(Deno,createClient,async (_feature,_model,url,init)=>fetch(url,init),()=>true,thinking,async()=>news);
  const response=await serve(new Request('https://unit.test',{method:'POST',headers:{'x-editorial-cron':'test-secret'},body:'{}'}));
  return {response:await response.json(),status:response.status,calls,requests};
}
const candidate=value=>Response.json({candidates:[{content:{parts:[{text:JSON.stringify(value)}]}}]});
const question={policy_version:2,curriculum_day:1,skill:'greetings',type:'mcq',language:'en',prompt:'Choose a simple morning greeting.',
 options:['Good morning','Good night','Goodbye','See you later'],answer:0,explanation:'Good morning is used as a greeting in the morning.',revision:'Use morning greetings before noon.'};
const practice=await handler('practice-generator/index.ts',{jobs:[{step:1,needed:1},{step:11,needed:1}],
 provider:(_url,_body,n)=>n===1 ? Response.json({}, {status:429}) : candidate([question])});
assert.equal(practice.calls.filter(c=>c.name==='finish_practice_generation').length,2,'Every claimed step must finish even when one is rate limited');
assert.equal(practice.requests.length,2);
assert.ok(practice.requests.every(r=>!/-\d+ Hindi/.test(r.body.contents[0].parts[0].text)),'Partial retries cannot request negative Hindi counts');
assert.equal(practice.response.results[1].error,null);

const editorial=await handler('editorial-ai/index.ts',{model:'gemini-3.6-flash',plan:[{category:'gk',count:1,levels:[]}],
 provider:(_url,_body,n)=>n===1 ? Response.json({}, {status:429}) : candidate([{prompt:'Which is the largest ocean?',options:['Pacific','Arctic','Indian','Atlantic'],answer:0,explanation:'The Pacific is the largest ocean.',topic:'World geography',level:'Beginner'}])});
assert.equal(editorial.status,200);
assert.equal(editorial.requests.length,2);
assert.match(editorial.requests[1].url,/gemini-3\.1-flash-lite/);
assert.equal(editorial.calls.find(c=>c.name==='finish_adaptive_editorial_run').args.candidates.length,1);

const current=await handler('editorial-ai/index.ts',{plan:[{category:'current',count:1,levels:[]}],provider:(_url,body)=>{
 if(body.tools) return Response.json({candidates:[{content:{parts:[{text:'No verified facts found.'}]},groundingMetadata:{groundingChunks:[],groundingSupports:[]}}]});
 throw new Error('Must not generate unsourced current affairs');
}});
assert.equal(current.calls.find(c=>c.name==='finish_adaptive_editorial_run').args.candidates.length,0);
assert.equal(current.response.incomplete,true);
assert.ok(current.calls.find(c=>c.name==='finish_adaptive_editorial_run').args.report.reasons.some(r=>r.code==='insufficient_cited_questions'));
console.log('PASS provider handlers: parallel practice release, model fallback, and rejection of unsourced news.');

const sourced=await handler('editorial-ai/index.ts',{plan:[{category:'current',count:1,levels:[]}],
 news:[{fact:'BBC News published this report on 2026-12-14: A university launched a new telescope.',url:'https://www.bbc.com/news/articles/test',title:'BBC News: Telescope',dateBasis:'publication',publishedOn:'2026-12-14'}],
 provider:(_url,body)=>body.tools ? Response.json({}, {status:429}) : candidate([{prompt:'According to the published report, what did the university launch?',options:['Telescope','Road','Bridge','Port'],answer:0,explanation:'The cited report describes a new telescope.',topic:'Science and technology',level:'Beginner',eventDate:'2026-12-14',evidence:0}])});
const sourceItem=sourced.calls.find(c=>c.name==='finish_adaptive_editorial_run').args.candidates[0].data;
assert.equal(sourceItem.dateBasis,'publication');
assert.match(sourceItem.source,/bbc.com/);
assert.equal(sourceItem.sourcePublishedAt,'2026-12-14');
assert.equal(sourced.requests.filter(r=>r.body.tools).length,0,'Scheduled news must not depend on Search quota when publisher evidence is ready');
console.log('PASS publisher-first news generation with publication-date provenance.');
