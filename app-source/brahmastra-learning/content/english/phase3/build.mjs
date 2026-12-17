import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {all as previous,norm} from '../build-bank.mjs';
import {bank as baseline, generated as firstCoverage} from '../coverage/build.mjs';
import {makeCard} from '../phase2/grammar.mjs';
import {cap,pick,makeCard as legacyCard} from '../coverage/grammar.mjs';
const root=new URL('.',import.meta.url);
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=async f=>readFile(new URL(f,root),'utf8');
const sources=[await read('../coverage/everyday.tsv'),await read('../phase2/scenes.tsv'),await read('../coverage/scenes.tsv')];
const scenes=[];const seenScene=new Set();
for (let group=0;group<sources.length;group++){
 const lines=sources[group].split('\n').filter(l=>l.trim()&&!l.startsWith('#'));
 for(let j=0;j<lines.length;j++){
  const parts=lines[j].split('|');assert.equal(parts.length,7);
  const [actor,verb,past,pp,obj,context,meaning]=parts;
  let key=norm(actor+' '+verb+' '+obj);
  if(seenScene.has(key))continue;seenScene.add(key);
  scenes.push({index:scenes.length,actor,verb,past,pp,obj,context,meaning,easy:group===0||(group===1&&j<60),fresh:group===1});
 }
}
const manual= (await read('../../phase2-manual/drafts.jsonl')).trim().split('\n').map(JSON.parse).filter(x=>x.language==='en');
assert.equal(manual.length,25);
const sql=await read('../../../supabase/migrations/20261217161000_level_curriculum.sql');
const segments=[...sql.matchAll(/\((\d+),(\d+),\$j\$([\s\S]*?)\$j\$::jsonb\)/g)].map(m=>({start:+m[1],end:+m[2],topics:JSON.parse(m[3])}));
assert.equal(segments.length,8);
const topics=[], levels=[];
const objectives=['Identify the feature in familiar examples.','Distinguish the feature from similar forms.','Apply it in a sentence.','Correct a plausible mistake.','Transfer it to a new situation.','Work with competing cues in a longer sentence.','Justify the choice between related forms.','Edit an unfamiliar passage.','Interpret the feature in context.','Produce a constrained sentence and check the rule.'];
for(const seg of segments){
 const count=seg.topics.length, span=(seg.end-seg.start+1)/count, offset=topics.length;
 topics.push(...seg.topics.map(t=>({topic:t[0],rule:t[1],example:t[2]})));
 for(let l=seg.start;l<=seg.end;l++){
  const phase=(l-seg.start)%span+1, topic=offset+Math.floor((l-seg.start)/span);
  levels.push({level:l,topic,phase,stages:span,objective:objectives[phase-1],reviewFrom:l%100===0?l-99:l%10===0?l-9:l});
 }
}
assert.equal(topics.length,60);assert.equal(levels.length,500);
const formats=['mcq','fill','find_mistake','correction','arrangement','vocabulary','matching','transformation','reading','sentence_creation'];

const phase2=(await readFile(resolve(process.argv[3]),'utf8')).trim().split('\n').map(JSON.parse);
assert.equal(phase2.length,12950);
const existing=[...baseline,...manual,...phase2];
const existingByLevel=Array.from({length:501},()=>[]);
for(const r of existing)existingByLevel[r.level_number].push(r);
const targetFor=l=>[40,50,60,70,90][Math.floor((l-1)/100)];
const attemptsFor=l=>[10,10,15,15,20][Math.floor((l-1)/100)];
const weights=[4,3,2,2,2,2,1,1,2,1];
function plan(level){
 const target=targetFor(level),old=existingByLevel[level];
 const counts=formats.map(f=>old.filter(r=>r.question.format===f).length);
 const quota=Math.max(0,target-old.length),schedule=[];
 for(let i=0;i<quota;i++){
   const k=counts.map((n,j)=>({j,ratio:n/weights[j]})).sort((a,b)=>a.ratio-b.ratio||a.j-b.j)[0].j;
   counts[k]++;schedule.push(formats[k]);
 }
 // Interleave types, avoiding all early revisions being the same task type.
 return schedule.map((f,i)=>({f,key:sha(level+'|'+i)})).sort((a,b)=>a.key.localeCompare(b.key)).map(x=>x.f);
}
const old=new Set(existing.map(x=>norm(x.question.prompt+' '+(x.question.passage||''))));
const seen=new Set(old),seenOps=new Set(existing.map(x=>x.provenance?.construction).filter(Boolean)),seenCores=new Set(),generated=[],rejections={normalized:0,semanticOperation:0,lexicalNear:0,invalidConstruction:0,core:0,nearFlagged:0};
const uses=Array.from({length:60},()=>({next:0,scenes:new Set()}));
const practical=new Set(['gardener','baker','carpenter','librarian','teacher','farmer','cook','coach','builder','driver','tailor','mechanic','photographer','electrician','volunteer','painter','sailor','plumber','merchant','musician','florist','cashier','shopkeeper','postmaster','delivery worker','craftsperson','maintenance worker','organiser','artist','nurse','trainer','editor','secretary','instructor','assistant','designer','technician','operator','surveyer','surveyor','curator','reporter','conservator']);
const poolFor=t=>t<5?scenes.filter(x=>x.easy):t<20?scenes.filter(x=>x.easy||practical.has(x.actor)):scenes.filter(x=>!x.easy);
const clean=s=>s.replace(/\s+/g,' ').trim().replace(/\s+([.,!?;:])/g,'$1').replace(/“\s+/g,'“').replace(/\s+”/g,'”');
const render=(c,a)=>clean(c.before+' '+a+' '+c.after);
const gap=c=>render(c,'____');
const shuffled=(a,key)=>[...a].map((x,i)=>({x,k:sha(key+'|'+i)})).sort((a,b)=>a.k.localeCompare(b.k)).map(x=>x.x);
const parts=c=>{
 let a=[c.before,c.answer,c.after].map(clean).filter(Boolean);
 if(a.length<3) a=c.sentence.split(/\s+/);
 if(a.length<3)throw Error('Too few parts');
 return a;
};
const splitExamples=(topic,phase,scene)=>{
 const ideas=[];
 for(let t=1;t<20&&ideas.length<2;t++){
  try{
   const pool=poolFor(topic); const x=makeCard(topic,pool[(scene.index+17*t)%pool.length],scene.index+17*t,phase).sentence;
   if(!ideas.includes(x))ideas.push(x);
  }catch{}
 }
 assert.equal(ideas.length,2);
 return ideas;
};
// Inverted index for conservative near-exact prompt rejection. Check only
// pairs sharing enough distinct tokens to attain Jaccard >= 0.88.
const tokenSets=[], index=new Map();
function toks(s){return new Set(s.split(' ').filter(Boolean));}
function add(key){
 const set=toks(key),id=tokenSets.length;
 tokenSets.push(set);
 for(const t of set){if(!index.has(t))index.set(t,[]);index.get(t).push(id);}
}
for(const key of old)add(key);
function near(key){
 const set=toks(key), overlaps=new Map();
 for(const t of set)for(const j of index.get(t)||[]){
  const n=tokenSets[j].size;
  if(n<set.size*.88||n>set.size/.88)continue;
  overlaps.set(j,(overlaps.get(j)||0)+1);
 }
 for(const [j,count] of overlaps)if(count/(set.size+tokenSets[j].size-count)>.88)return true;
 return false;
}
const makeOptions=(answer,wrong,key)=>{
 const options=shuffled([...new Set([answer,...wrong])],key);
 assert.equal(options.length,4);
 assert.equal(new Set(options.map(x=>x.trim().toLowerCase())).size,4,'case-folded options must be distinct');
 return options;
};
function card(t,scene,i,phase){return makeCard(t,scene,i,phase);}
function renderItem(format,t,stage,scene,i,level){
 const c=card(t,scene,i,stage), topic=topics[t], pool=poolFor(t); const context=c.context;
 // Source scenario context is used on application/analysis stages where it
 // supplies relevant detail. The cue itself sets the grammatical intent.
 const richer=stage>=3&&![0,1,4,8,13,14,52,53,58].includes(t);
 const intro=richer?context+' ':'';
 const cue=c.cue;
 const q={language:'en',format,skill:topic.topic,rule:topic.rule,
  rule_usage:'Use this rule when you need to '+cue[0].toLowerCase()+cue.slice(1),
  method:'1. Read the full context and identify the target feature. 2. '+cue+' 3. Check the resulting statement: '+c.sentence,
  explanation:c.why,
  note:topic.rule+' '+c.why,
  examples:splitExamples(t,stage,scene).map(x=>x===c.sentence?topic.example:x),
  common_mistake:'Avoid “'+c.wrong[0]+'” in this context. '+c.why,
  trick:cue+' Check the whole sentence, not one isolated word.'};
 const key=[t,format,scene.index,i,stage].join(':'); let solution;
 if(format==='mcq'||format==='fill'){
  q.prompt=intro+cue+' Complete: '+gap(c);
  if(format==='fill'){
   q.prompt+=' Type one expression from: '+shuffled([c.answer,...c.wrong],key).join(' / ')+'.';
   q.type='fill';solution={type:'fill',value:c.answer,variants:[c.answer],case_sensitive:t===0||t===18||t===48};
  }else{q.type='mcq';q.options=makeOptions(c.answer,c.wrong,key);solution={type:'mcq',value:c.answer};}
 }else if(format==='find_mistake'){
  const wrong=c.wrong[0],words=[...new Set((c.before+' '+c.after).match(/[A-Za-z]+(?:['’][A-Za-z]+)?/g)||[])].filter(x=>x.toLowerCase()!==wrong.toLowerCase());
  if(words.length<3)throw Error('Not enough context words for error spotting');
  q.prompt=intro+cue+' Which marked expression fails to fit the intended meaning in: '+render(c,wrong);
  q.type='mcq';q.options=makeOptions(wrong,shuffled(words,key).slice(0,3),key);solution={type:'mcq',value:wrong};
  q.explanation='“'+wrong+'” should be “'+c.answer+'”. '+c.why;
 }else if(format==='correction'){
  q.prompt=intro+cue+' Choose the best correction of: '+render(c,c.wrong[0]);
  q.type='mcq';q.options=makeOptions(c.sentence,c.wrong.map(x=>render(c,x)),key);solution={type:'mcq',value:c.sentence};
 }else if(format==='arrangement'){
  const p=parts(c);
  q.prompt=intro+cue+' Arrange these groups as a complete sentence with the intended grammatical form: '+shuffled(p,key).join(' / ');
  q.type='arrangement';q.tiles=shuffled(p,key+'tiles');solution={type:'arrangement',value:p};
  q.explanation='The intended order is “'+c.sentence+'”. '+c.why;
 }else if(format==='vocabulary'){
  // The lexical cue is tied to an independently authored work event. At
  // later stages the topic-specific context is included as well.
  q.prompt=intro+'In the example “'+c.baseline+'”, what does the action word “'+scene.verb+'” mean?';
  // Use related action meanings as distractors; exclude homonymous meanings.
  const meanings=[...new Set(shuffled(pool.filter(s=>s.verb!==scene.verb&&s.meaning!==scene.meaning).map(s=>s.meaning),key))].slice(0,3);
  q.type='mcq';q.options=makeOptions(scene.meaning,meanings,key);solution={type:'mcq',value:scene.meaning};
  q.explanation='In this event, '+scene.verb+' means to '+scene.meaning+'.';
  q.rule='Use surrounding nouns and actions to determine the meaning of a word in context.';
  q.rule_usage='Choose the verb meaning that fits the actor, object and situation.';
  q.method='Identify what was done to '+scene.obj+'. Compare each definition with that action.';
  q.note=scene.context+' The action verb means to '+scene.meaning+'. Curriculum connection: '+topic.rule;
  q.examples=[c.baseline,cap('to '+scene.verb)+' means to '+scene.meaning+'.'];
  q.common_mistake='Do not select a definition merely because it refers to another work activity.';
  q.trick='Match the action to the thing affected.';
  // Preserve the actual grammar focus in the prompt; otherwise the same
  // vocabulary exercise could repeat across completely different topics.
  q.prompt+=' The grammar example for this level is “'+c.sentence+'”.';
 }else if(format==='matching'){
  const cards=[c];
  for(let k=1;k<pool.length&&cards.length<3;k++){
   try{
    const c2=card(t,pool[(scene.index+11*k)%pool.length],i+11*k,stage);
    if(!cards.some(x=>x.answer===c2.answer||(x.source+' '+gap(x))===(c2.source+' '+gap(c2))))cards.push(c2);
   }catch{}
  }
  if(cards.length===3){
   const pairs=cards.map(x=>[x.source+' '+x.cue+' '+gap(x),x.answer]);
   q.prompt='Match each '+topic.topic.toLowerCase()+' example to its correct grammatical expression. '+cards.map(x=>gap(x)).join(' / ');
   q.left=pairs.map(x=>x[0]);q.right=shuffled(pairs.map(x=>x[1]),key);
   solution={type:'matching',value:Object.fromEntries(pairs)};
  }else{
   // A topic may have one invariant answer (e.g. a punctuation rule).
   // In that case match grammatical examples to their distinct completed
   // forms, not three identical right-hand choices.
   const trio=[c];
   for(let k=1;k<pool.length&&trio.length<3;k++){
    try{const c2=card(t,pool[(scene.index+13*k)%pool.length],i+13*k,stage);
      if(!trio.some(x=>x.sentence===c2.sentence||(x.source+' '+gap(x))===(c2.source+' '+gap(c2))))trio.push(c2);}catch{}
   }
   assert.equal(trio.length,3);
   const pairs=trio.map(x=>[x.source+' '+x.cue+' '+gap(x),x.sentence]);
   q.prompt='Match the '+topic.topic.toLowerCase()+' contexts to the full completed statements. '+trio.map(x=>gap(x)).join(' / ');
   q.left=pairs.map(x=>x[0]);q.right=shuffled(pairs.map(x=>x[1]),key);
   solution={type:'matching',value:Object.fromEntries(pairs)};
   cards.splice(0,cards.length,...trio);
  }
  q.type='matching';q.explanation=cards.map(x=>x.sentence+' — '+x.why).join(' ');
 }else if(format==='transformation'){
  q.prompt=intro+'Apply the requested grammatical change. '+cue+' Complete this target sentence: '+gap(c)+' Write the whole sentence.';
  if(t>=30&&t<=39||t===56)q.prompt=intro+'Source: “'+c.source+'” '+cue+' Write the complete target: '+gap(c);
  q.type='fill';solution={type:'fill',value:c.sentence,variants:[c.sentence],case_sensitive:true};
  q.explanation='The requested completed form is “'+c.sentence+'”. '+c.why;
 }else if(format==='reading'){
  q.passage=context+' '+c.sentence;
  q.prompt='Read the passage. '+cue+' Which expression completes the statement from the passage: '+gap(c);
  q.type='mcq';q.options=makeOptions(c.answer,c.wrong,key);solution={type:'mcq',value:c.answer};
  q.explanation='The passage contains “'+c.sentence+'”. '+c.why;
 }else if(format==='sentence_creation'){
  q.prompt=intro+cue+' Write one complete sentence using these groups without adding or omitting words: '+shuffled(parts(c),key).join(' / ');
  q.type='fill';solution={type:'fill',value:c.sentence,variants:[c.sentence],case_sensitive:true};
  q.explanation='One constrained target sentence is “'+c.sentence+'”. '+c.why;
 }else throw Error(format);
 assert(q.prompt.length>=12 && q.prompt.length<=1000);
 assert(q.examples.length===2&&q.examples[0]!==q.examples[1]);
 const sourceKey=norm(q.prompt+' '+(q.passage||''));
 // A construction identity includes more than names/numbers. It records the
 // topic, actual semantic event, task operation and grammatical target.
 // This is a pre-review key, not an independent semantic review verdict.
 const operation=norm([t,format,c.sentence,cue].join('|'));
 const core=norm([t,c.sentence].join('|'));
 return {sourceKey,operation,core,item:{
  id:'phase3-en-'+sha(sourceKey).slice(0,24),language:'en',question:q,solution,
  level_number:level,reviewed:false,review_method:null,semantic_key:null,
  review_status:'pending_independent_editorial_review',
  provenance:{kind:'offline_phase3_rule_composed_draft',scene:scene.index,topic:t,stage,construction:operation,core,pattern:c.pattern}
 }};
}
const byLevel={};
for(const l of levels){
 const scope=[...new Set(levels.slice(l.reviewFrom-1,l.level).map(x=>x.topic))];
 const schedule=plan(l.level),quota=schedule.length;
 byLevel[l.level]={level:l.level,topic:topics[l.topic].topic,scope:scope.map(t=>topics[t].topic),existing:existingByLevel[l.level].length,target:targetFor(l.level),attempt_size:attemptsFor(l.level),new_drafts:0,planned:quota};
 for(let k=0;k<schedule.length;k++){
  const t=scope[k%scope.length],u=uses[t],format=schedule[k],pool=poolFor(t);let accepted=false,lastError='';
  for(let tries=0;tries<pool.length*32&&!accepted;tries++){
   const i=u.next++,idx=(i*37+t*17+Math.floor(i/pool.length))%pool.length;
   const scene=pool[idx];
   let r;
   try{r=renderItem(format,t,l.phase,scene,i,l.level);}
   catch(e){rejections.invalidConstruction++;lastError=String(e.message);continue;}
   if(seen.has(r.sourceKey)){rejections.normalized++;continue;}
   if(seenOps.has(r.operation)){rejections.semanticOperation++;continue;}
   if(tries<24&&seenCores.has(r.core)){rejections.core++;continue;}
   if(near(r.sourceKey)){if(tries<24){rejections.lexicalNear++;continue;}rejections.nearFlagged++;r.item.provenance.near_similarity_flag=true;}
   seen.add(r.sourceKey);seenOps.add(r.operation);seenCores.add(r.core);add(r.sourceKey);
   generated.push({...r.item,position:existingByLevel[l.level].length+1+k,difficulty:l.level});byLevel[l.level].new_drafts++;accepted=true;
  }
  if(!accepted){console.error('Unable to fill '+l.level+' '+format+' topic '+t+' '+lastError+' '+JSON.stringify(rejections));break;}
 }
 if(byLevel[l.level].new_drafts!==quota){console.error('short level '+l.level+' '+byLevel[l.level].new_drafts+'/'+quota);}
}
const out=resolve(process.argv[2]||'/tmp/english-phase2');
await mkdir(out,{recursive:true});
await writeFile(resolve(out,'drafts.jsonl'),generated.map(x=>JSON.stringify(x)).join('\n')+'\n');
const reserve=levels.flatMap(l=>existingByLevel[l.level].slice(targetFor(l.level)).map(r=>r.id));
const manifest={language:'en',target:31000,existing:existing.length,generated:generated.length,reserve:reserve.length,remaining:31000-existing.length-generated.length+reserve.length,reviewed:0,published:0,rejections,levels:byLevel,scenes:scenes.length,reserve_ids:reserve};
await writeFile(resolve(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({...manifest,levels:undefined,reserve_ids:undefined}));
assert.equal(manifest.remaining,0,'Unfilled level targets');
