import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {generated as previous} from '../coverage/build.mjs';
import {singleCard,pairCard} from '../phase2/grammar.mjs';
import {finalize} from '../phase2/finalize.mjs';
import {pick} from '../coverage/grammar.mjs';
const dir=new URL('.',import.meta.url),read=f=>readFile(new URL(f,dir),'utf8');
export const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[0-9०-९]+/gu,'#').replace(/[\p{P}\p{S}\s]+/gu,' ').trim();
const sha=x=>createHash('sha256').update(x).digest('hex');
const scenes=[];const uniqueScenes=new Set();
for(const [file,group] of [['../coverage/scenes.tsv',0],['../phase2/scenes.tsv',1]]){
 const lines=(await read(file)).split('\n').filter(x=>x.trim()&&!x.startsWith('#'));
 for(let n=0;n<lines.length;n++){
  const a=lines[n].split('|');assert.equal(a.length,9);
  const [actor,ag,obj,og,root,pm,pf,context,meaning]=a;
  const key=norm(actor+' '+root+' '+obj);if(uniqueScenes.has(key))continue;uniqueScenes.add(key);
  scenes.push({index:scenes.length,actor,ag,obj,og,root,pm,pf,context,meaning,easy:n<60,fresh:group===1});
 }
}
const manual=(await read('../../phase2-manual/drafts.jsonl')).trim().split('\n').map(JSON.parse).filter(x=>x.language==='hi');assert.equal(manual.length,25);
const sql=await read('../../../supabase/migrations/20261217161000_level_curriculum.sql');
const topics=[],levels=[];
const objectives=['परिचित उदाहरणों में नियम पहचानें।','मिलते-जुलते रूपों से अंतर करें।','स्पष्ट वाक्य में नियम लागू करें।','सामान्य त्रुटि सुधारें और कारण बताएं।','नए प्रसंग में नियम लागू करें।','लंबे वाक्य में नियम और दूसरे संकेतों को पहचानें।','मिलते-जुलते रूपों के अर्थ की तुलना करें।','छोटे अनुच्छेद में इस नियम की त्रुटि सुधारें।','कई वाक्यों वाले गद्यांश में नियम समझें।','दिए निर्देश के अनुसार वाक्य बनाकर सुधारें।'];
const segments=[...sql.matchAll(/\((\d+),(\d+),\$j\$([\s\S]*?)\$j\$::jsonb\)/g)].map(m=>({start:+m[1],end:+m[2],topics:JSON.parse(m[3])}));
for(const seg of segments){
 const count=seg.topics.length,span=(seg.end-seg.start+1)/count,offset=topics.length;
 topics.push(...seg.topics.map(t=>({topic:t[3],rule:t[4],example:t[5]})));
 for(let l=seg.start;l<=seg.end;l++){
  const phase=(l-seg.start)%span+1,topic=offset+Math.floor((l-seg.start)/span);
  levels.push({level:l,topic,phase,stages:span,objective:objectives[phase-1],reviewFrom:l%100===0?l-99:l%10===0?l-9:l});
 }
}
assert.equal(topics.length,60);assert.equal(levels.length,500);
const formats=['mcq','fill','find_mistake','correction','arrangement','vocabulary','matching','transformation','reading','sentence_creation'];
const practical=new Set(['किसान','माली','बढ़ई','दर्जी','दर्जिन','नाविक','डाकिया','शिक्षक','शिक्षिका','खिलाड़ी','रसोइया','कलाकार','शिल्पकार','संगीत प्रशिक्षक','कर्मचारी','पुस्तकाध्यक्ष','प्रशिक्षिका','प्रशिक्षक','लेखाकार','अध्यापिका','सहायक','व्यापारी','चालक','प्रबंधक','लेखिका','चित्रकार']);
const poolFor=t=>t<5?scenes.filter(x=>x.easy):t<20?scenes.filter(x=>x.easy||practical.has(x.actor)):scenes.filter(x=>!x.easy);
const makeCard=singleCard;
const clean=s=>s.replace(/\s+/g,' ').trim().replace(/\s+([।!?;:,])/g,'$1').replace(/“\s+/g,'“').replace(/\s+”/g,'”');
const render=(c,a)=>clean(c.before+' '+a+' '+c.after),gap=c=>render(c,'____');
const shuffle=(a,key)=>[...a].map((x,i)=>({x,k:sha(key+'|'+i)})).sort((a,b)=>a.k.localeCompare(b.k)).map(x=>x.x);
function parts(c){
 let p=[c.before,c.answer,c.after].map(clean).filter(Boolean);
 if(p.length<3||p.some(x=>x==='।'||x==='?'||x===',')){
  p=c.sentence.split(/\s+/);
 }
 if(p.length<3)throw Error('वाक्य के पर्याप्त भाग नहीं');
 return p;
}
function examplePair(topic,phase,scene,c){
 const pool=poolFor(topic),a=[];
 for(let d=1;d<pool.length&&a.length<2;d++){
  try{const x=makeCard(topic,pool[(scene.index+d*13)%pool.length],scene.index+d*13,phase).sentence;
   if(!a.includes(x)&&x!==c.sentence)a.push(x);
  }catch{}
 }
 assert.equal(a.length,2);
 return a;
}

const phase2=(await readFile(resolve(process.argv[3]),'utf8')).trim().split('\n').map(JSON.parse);
assert.equal(phase2.length,13025);
const existing=[...previous,...manual,...phase2];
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
const old=existing;
const seen=new Set(old.map(x=>norm(x.question.prompt+' '+(x.question.passage||''))));
const seenOps=new Set(existing.map(x=>x.provenance?.construction).filter(Boolean)),seenCore=new Set(),sets=[],index=new Map(),uses=Array.from({length:60},()=>0);
const rejections={normalized:0,semanticOperation:0,lexicalNear:0,invalidConstruction:0,core:0,nearFlagged:0};
function tokenSet(key){return new Set(key.split(' ').filter(Boolean));}
function near(key){
 const a=tokenSet(key),counts=new Map();
 for(const t of a)for(const j of index.get(t)||[]){
  const n=sets[j].size;if(n<a.size*.88||n>a.size/.88)continue;
  counts.set(j,(counts.get(j)||0)+1);
 }
 for(const [j,n] of counts)if(n/(a.size+sets[j].size-n)>.88)return true;
 return false;
}
function add(key){const a=tokenSet(key),j=sets.length;sets.push(a);for(const t of a){if(!index.has(t))index.set(t,[]);index.get(t).push(j);}}
for(const key of seen)add(key);
const uniqueVariants=a=>[...new Set([a,a.replace(/ \/ /g,'/'),a.replace(/ \/ /g,' /')])];
const options=(answer,wrong,key)=>{const a=shuffle([...new Set([answer,...wrong])],key);assert.equal(a.length,4);return a;};
function generate(format,t,scene,i,stage,level,tries){
 const topic=topics[t],pool=poolFor(t),key=[t,format,scene.index,i,stage].join(':');
 let c=makeCard(t,scene,i,stage);
 // New comparison tasks ask for two actual grammatical judgements, not changed
 // serial numbers. Familiar early stages mostly use single concrete examples.
 const lexical=t>=20&&t<=29||t>=33&&t<=38||t>=40&&t<=47||[49,51,53,58].includes(t);
 const allowPair=format!=='matching';
 if(allowPair&&((lexical&&i%5!==0)||(stage>=3&&i%3===0)||tries>pool.length/2)){
  const j=parseInt(sha('pair:'+t+':'+i).slice(0,8),16);
  const s2=pool[(scene.index+11+Math.floor(j/17))%pool.length];
  const c2=makeCard(t,s2,j,1+j%10);
  c=pairCard(c,c2,t);
 }

 // Only add relevant scenario context where the construction uses it.
 const intro=!c.paired&&stage>=3&&t<20&&!([0,1,4,8,12,18].includes(t))?scene.context+' ':stage>=5&&[30,31,32,39,50,52,55,56,57,59].includes(t)?scene.context+' ':'';
 const q={language:'hi',format,skill:topic.topic,rule:topic.rule,
  rule_usage:'इस नियम का प्रयोग: '+c.cue,
  method:'1. निर्देश ध्यान से पढ़ें। 2. '+c.cue+' 3. नियम लगाकर पूरा उत्तर और उसका अर्थ जाँचें: “'+c.sentence+'”।',
  explanation:c.why,note:topic.rule+' '+c.why,
  examples:examplePair(t,stage,scene,c),
  common_mistake:'“'+c.wrong[0]+'” को इस प्रसंग में सही न मानें। '+c.why,
  trick:c.cue+' पूरे शब्द और प्रसंग को साथ में देखें।'};
 let solution,taskCore;
 if(format==='mcq'||format==='fill'){
  q.prompt=c.paired?c.cue+' '+c.before+' ____।':intro+c.cue+' रिक्त स्थान भरें: '+gap(c);
  if(format==='fill'){
   q.prompt+=' दिए रूपों में से सही रूप लिखें: '+shuffle([c.answer,...c.wrong],key).join(' / ')+'।';
   q.type='fill';solution={type:'fill',value:c.answer,variants:c.paired?uniqueVariants(c.answer):[c.answer]};
  }else{q.type='mcq';q.options=options(c.answer,c.wrong,key);solution={type:'mcq',value:c.answer};}
 }else if(format==='find_mistake'&&c.paired){
 const a=c.first,b=c.second,wrong=a.wrong[0];
 const distract=[...new Set([a.answer,b.answer,...(a.before+' '+a.after).match(/[\p{L}\p{M}]+/gu)||[]])].filter(x=>x!==wrong).slice(0,3);
 q.prompt='पहले उदाहरण में एक गलत पद है, दूसरा सही है। गलत पद पहचानें: '+render(a,wrong)+' / '+b.sentence;
 q.type='mcq';q.options=options(wrong,distract,key);solution={type:'mcq',value:wrong};q.explanation='पहले उदाहरण में “'+wrong+'” को “'+a.answer+'” करना चाहिए। '+a.why+' दूसरा उदाहरण सही है: '+b.why;
 }else if(format==='find_mistake'){
  const wrong=c.wrong[0],parts=[...new Set((c.before+' '+c.after).match(/[\p{L}\p{M}]+/gu)||[])].filter(x=>x!==wrong);
  if(parts.length<3)throw Error('त्रुटि पहचानने के लिए पर्याप्त पद नहीं');
  q.prompt=intro+c.cue+' इस उदाहरण में गलत पद या गलत कथन पहचानें: '+render(c,wrong);
  q.type='mcq';q.options=options(wrong,shuffle(parts,key).slice(0,3),key);solution={type:'mcq',value:wrong};
  q.explanation='“'+wrong+'” की जगह “'+c.answer+'” सही है। '+c.why;
 }else if(format==='correction'){
  q.prompt=c.paired?c.cue+' '+c.before+'। गलत संयुक्त उत्तर “'+c.wrong[0]+'” है; सही संयुक्त उत्तर चुनें।':intro+c.cue+' दिए हुए अशुद्ध उदाहरण का सही रूप चुनें: '+render(c,c.wrong[0]);
  q.type='mcq';q.options=c.paired?options(c.answer,c.wrong,key):options(c.sentence,c.wrong.map(x=>render(c,x)),key);solution={type:'mcq',value:c.paired?c.answer:c.sentence};
 }else if(format==='arrangement'&&c.paired){
 const a=c.first,b=c.second;
 const p=['पहला: '+a.before,clean(a.answer+' '+a.after),'दूसरा: '+b.before,clean(b.answer+' '+b.after)];
 if(new Set(p).size!==p.length)throw Error('पद समान हैं');
 q.prompt='पहले और दूसरे उदाहरण को सही क्रम में पूरा करें। पहले चिह्नित उदाहरण के पद पहले लगाएँ: '+shuffle(p,key).join(' / ');
 q.type='arrangement';q.tiles=shuffle(p,key+'tiles');solution={type:'arrangement',value:p};
 q.explanation=a.sentence+' '+b.sentence+' '+c.why;
 }else if(format==='arrangement'){
  const p=parts(c);q.prompt=intro+c.cue+' दिए पदों को स्वाभाविक क्रम में लगाकर सही वाक्य बनाएँ: '+shuffle(p,key).join(' / ');
  q.type='arrangement';q.tiles=shuffle(p,key+'tiles');solution={type:'arrangement',value:p};
  q.explanation='सही क्रम: “'+c.sentence+'”। '+c.why;
 }else if(format==='vocabulary'&&c.paired){
 const a=c.first,b=c.second;
 if(a.word===b.word||a.meaning===b.meaning)throw Error('शब्दार्थ समान');
 const other=pool.filter(x=>x.meaning!==a.meaning&&x.meaning!==b.meaning)[0]?.meaning;
 if(!other)throw Error('विकल्प नहीं');
 const answer=a.meaning+' / '+b.meaning,wrong=[b.meaning+' / '+a.meaning,a.meaning+' / '+other,other+' / '+b.meaning];
 q.prompt='संदर्भ 1: '+a.baseline+' संदर्भ 2: '+b.baseline+' क्रम से “‘'+a.word+'’” और “‘'+b.word+'’” का उचित अर्थ चुनें।';
 q.type='mcq';q.options=options(answer,wrong,key);solution={type:'mcq',value:answer};
 q.explanation=a.word+' का अर्थ '+a.meaning+'; '+b.word+' का अर्थ '+b.meaning+' है।';
 q.rule='प्रसंग के अनुसार शब्द का अर्थ पहचानें।';q.rule_usage='दो शब्दों का अर्थ उनके अलग प्रयोग में समझें।';q.method='1. पहला शब्द पढ़ें। 2. दूसरा संदर्भ पढ़ें। 3. दोनों अर्थ उसी क्रम में चुनें।';q.note=q.explanation;q.common_mistake='दोनों शब्दों के अर्थ का क्रम न बदलें।';q.trick='संदर्भ और अर्थ को साथ मिलाएँ।';
 }else if(format==='vocabulary'){
  const meaning=c.meaning,word=c.word;
  // Context-specific lexical card where the grammar example itself supplies
  // the word and its meaning; otherwise the original event supplies it.
  const distractors=[];
  for(let d=1;d<pool.length&&distractors.length<3;d++){
   try{const x=makeCard(t,pool[(scene.index+d*17)%pool.length],i+d*17,stage);
    if(x.meaning!==meaning&&x.word!==word&&!distractors.includes(x.meaning))distractors.push(x.meaning);
   }catch{}
  }
  for(const x of shuffle(pool,key))if(distractors.length<3&&x.meaning!==meaning&&!distractors.includes(x.meaning))distractors.push(x.meaning);
  q.prompt='संदर्भ: '+c.baseline+' यहाँ “'+word+'” का उचित अर्थ क्या है? व्याकरण का उदाहरण: '+c.sentence;
  q.type='mcq';q.options=options(meaning,distractors,key);solution={type:'mcq',value:meaning};
  q.explanation='“'+word+'” यहाँ '+meaning+' के अर्थ में है।';
  q.rule='शब्द का अर्थ उसके प्रसंग, पद और वाक्य के प्रयोग से पहचानें।';
  q.rule_usage='सही अर्थ वाले पद का चयन करते समय संदर्भ और प्रयोजन देखें।';
  q.method='पहले “'+word+'” के प्रसंग को पढ़ें; फिर अर्थ की तुलना विकल्पों से करें।';
  q.note='इस शब्द का यहाँ अर्थ '+meaning+' है। मूल पाठ का नियम: '+topic.rule;
  q.common_mistake='शब्द का ऐसा अर्थ न चुनें जो इस प्रसंग से मेल न खाए।';
  q.trick='प्रसंग से जुड़ा अर्थ सबसे पहले पहचानें।';
 }else if(format==='matching'){
  let cards=[c],different=true;
  for(let d=1;d<pool.length&&cards.length<3;d++){
   try{const x=makeCard(t,pool[(scene.index+d*11)%pool.length],i+d*11+Math.floor(i/7),stage);
    if(!cards.some(a=>a.answer===x.answer||gap(a)===gap(x)))cards.push(x);
   }catch{}
  }
  if(cards.length<3){
   different=false;cards=[c];
   for(let d=1;d<pool.length&&cards.length<3;d++){
    try{const x=makeCard(t,pool[(scene.index+d*13)%pool.length],i+d*13+Math.floor(i/7),stage);
     if(!cards.some(a=>a.sentence===x.sentence||gap(a)===gap(x)))cards.push(x);
    }catch{}
   }
  }
  assert.equal(cards.length,3);
  const pairs=cards.map(x=>[x.cue+' '+gap(x),different?x.answer:x.sentence]);
  q.prompt='“'+topic.topic+'” के तीन उदाहरणों को '+(different?'सही पदों':'पूर्ण सही रूपों')+' से मिलाइए: '+cards.map(x=>gap(x)).join(' / ');
  q.type='matching';q.left=pairs.map(x=>x[0]);q.right=shuffle(pairs.map(x=>x[1]),key);
  solution={type:'matching',value:Object.fromEntries(pairs)};taskCore=cards.map(x=>x.sentence).sort().join(' | ');
  q.explanation=cards.map(x=>x.sentence+' — '+x.why).join(' ');
 }else if(format==='transformation'){
  q.prompt=c.paired?c.cue+' '+c.before+' ____। दोनों सही पद उसी क्रम में / से अलग करके लिखें।':intro+'निर्देश के अनुसार लक्षित पूरा वाक्य लिखें। '+c.cue+' '+gap(c);
  if(!c.paired&&[30,31,32,39,56].includes(t))q.prompt='मूल रूप: “'+c.source+'”। '+c.cue+' पूरा लक्षित रूप लिखें: '+gap(c);
  q.type='fill';solution={type:'fill',value:c.paired?c.answer:c.sentence,variants:c.paired?uniqueVariants(c.answer):[c.sentence]};
  q.explanation='निर्देश के अनुसार सही रूप “'+c.sentence+'” है। '+c.why;
 }else if(format==='reading'){
  q.passage=c.paired?c.first.sentence+' '+c.second.sentence:c.context+' '+c.sentence;
  q.prompt=c.paired?'गद्यांश में दोनों उदाहरण पढ़िए। '+c.cue+' '+c.before+' ____।':'गद्यांश पढ़िए। '+c.cue+' गद्यांश के अनुसार यह कथन किस पद से पूरा होगा: '+gap(c);
  q.type='mcq';q.options=options(c.answer,c.wrong,key);solution={type:'mcq',value:c.answer};
  q.explanation='गद्यांश में “'+c.sentence+'” दिया है। '+c.why;
 }else if(format==='sentence_creation'){
  q.prompt=c.paired?'दोनों उदाहरणों को क्रम से पूरा करें। सही पदों सहित पूरा संयुक्त उत्तर लिखें: '+c.before+' ____।':intro+c.cue+' इन पदों का उपयोग करके बिना कोई शब्द छोड़े या जोड़े पूरा वाक्य लिखें: '+shuffle(parts(c),key).join(' / ');
  q.type='fill';solution={type:'fill',value:c.sentence,variants:[c.sentence]};
  q.explanation='निर्देशानुसार एक मानक उत्तर: “'+c.sentence+'”। '+c.why;
 }else throw Error(format);
 assert(q.prompt.length>=12&&q.prompt.length<=1000);
 assert(q.examples.length===2&&q.examples[0]!==q.examples[1]);
 const sourceKey=norm(q.prompt+' '+(q.passage||''));
 const operation=norm([topic.topic,format,taskCore||c.sentence,c.source].join('|'));
 const core=norm(topic.topic+' '+(taskCore||c.core||c.sentence));
 return {sourceKey,operation,core,item:{id:'phase3-hi-'+sha(sourceKey).slice(0,24),language:'hi',question:q,solution,
  level_number:level,reviewed:false,review_method:null,semantic_key:null,review_status:'pending_independent_editorial_review',
  provenance:{kind:'offline_phase3_rule_composed_draft',scene:scene.index,topic:t,stage,construction:operation,core,pattern:c.pattern||'शब्द-नियम',paired:!!c.paired}}};
}
const generated=[],byLevel={};
for(const l of levels){
 const scope=[...new Set(levels.slice(l.reviewFrom-1,l.level).map(x=>x.topic))];
 const schedule=plan(l.level),quota=schedule.length;
 byLevel[l.level]={level:l.level,topic:topics[l.topic].topic,scope:scope.map(t=>topics[t].topic),existing:existingByLevel[l.level].length,target:targetFor(l.level),attempt_size:attemptsFor(l.level),new_drafts:0,planned:quota};
 for(let k=0;k<schedule.length;k++){
  const t=scope[k%scope.length],pool=poolFor(t),format=schedule[k];let accepted=false,lastError='';
  for(let tries=0;tries<pool.length*12&&!accepted;tries++){
   const i=uses[t]++,scene=pool[(i*37+t*17+Math.floor(i/pool.length))%pool.length];let r;
   try{r=generate(format,t,scene,i,l.phase,l.level,tries);finalize([r.item]);r.sourceKey=norm(r.item.question.prompt+' '+(r.item.question.passage||''));r.item.id='phase3-hi-'+sha(r.sourceKey).slice(0,24);}
   catch(e){rejections.invalidConstruction++;lastError=String(e.message);continue;}
   if(seen.has(r.sourceKey)){rejections.normalized++;continue;}
   if(seenOps.has(r.operation)){rejections.semanticOperation++;continue;}
   if(tries<24&&seenCore.has(r.core)){rejections.core++;continue;}
   if(near(r.sourceKey)){if(tries<24){rejections.lexicalNear++;continue;}rejections.nearFlagged++;r.item.provenance.near_similarity_flag=true;}
   seen.add(r.sourceKey);seenOps.add(r.operation);seenCore.add(r.core);add(r.sourceKey);
   generated.push({...r.item,position:existingByLevel[l.level].length+1+k,difficulty:l.level});byLevel[l.level].new_drafts++;accepted=true;
  }
  if(!accepted){console.error('Unable to fill '+l.level+' '+format+' topic '+t+' '+lastError+' '+JSON.stringify(rejections));break;}
 }
 if(byLevel[l.level].new_drafts!==quota)console.error('short level '+l.level+' '+byLevel[l.level].new_drafts+'/'+quota);
}
const out=resolve(process.argv[2]||'/tmp/hindi-phase2');
await mkdir(out,{recursive:true});

await writeFile(resolve(out,'drafts.jsonl'),generated.map(x=>JSON.stringify(x)).join('\n')+'\n');
const reserve=levels.flatMap(l=>existingByLevel[l.level].slice(targetFor(l.level)).map(r=>r.id));
const manifest={language:'hi',target:31000,existing:existing.length,generated:generated.length,reserve:reserve.length,remaining:31000-existing.length-generated.length+reserve.length,reviewed:0,published:0,rejections,levels:byLevel,scenes:scenes.length,reserve_ids:reserve};
await writeFile(resolve(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({...manifest,levels:undefined,reserve_ids:undefined}));
assert.equal(manifest.remaining,0,'Unfilled level targets');
