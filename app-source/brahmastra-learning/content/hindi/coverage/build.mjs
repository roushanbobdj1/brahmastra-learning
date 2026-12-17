import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {makeCard,pick} from './grammar.mjs';
const dir=new URL('.',import.meta.url),read=f=>readFile(new URL(f,dir),'utf8');
export const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[0-9०-९]+/gu,'#').replace(/[\p{P}\p{S}\s]+/gu,' ').trim();
const sha=x=>createHash('sha256').update(x).digest('hex');
const sceneRows=(await read('scenes.tsv')).split('\n').filter(s=>s.trim()&&!s.startsWith('#'));
const scenes=sceneRows.map((row,index)=>{const a=row.split('|');assert.equal(a.length,9);
 const [actor,ag,obj,og,root,pm,pf,context,meaning]=a;return {index,actor,ag,obj,og,root,pm,pf,context,meaning};});
assert.equal(new Set(scenes.map(x=>x.actor+' '+x.root+' '+x.obj)).size,scenes.length);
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
const poolFor=t=>t<20?scenes.slice(0,60):t>=50?scenes.slice(60):scenes;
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
const seen=new Set(),seenOps=new Set(),sets=[],index=new Map(),uses=Array.from({length:60},()=>0);
const rejections={normalized:0,semanticOperation:0,lexicalNear:0,invalidConstruction:0};
function tokenSet(key){return new Set(key.split(' ').filter(Boolean));}
function near(key,group){
 const a=tokenSet(key),counts=new Map();
 for(const t of a)for(const j of index.get(group+'|'+t)||[]){
  const n=sets[j].size;if(n<a.size*.88||n>a.size/.88)continue;
  counts.set(j,(counts.get(j)||0)+1);
 }
 for(const [j,n] of counts)if(n/(a.size+sets[j].size-n)>.88)return true;
 return false;
}
function add(key,group){const a=tokenSet(key),j=sets.length;sets.push(a);for(const t of a){const k=group+'|'+t;if(!index.has(k))index.set(k,[]);index.get(k).push(j);}}
const options=(answer,wrong,key)=>{const a=shuffle([...new Set([answer,...wrong])],key);assert.equal(a.length,4);return a;};
function generate(format,t,scene,i,stage,level){
 const c=makeCard(t,scene,i,stage),topic=topics[t],pool=poolFor(t),key=[t,format,scene.index,i,stage].join(':');
 // Only add relevant scenario context where the construction uses it.
 const intro=stage>=3&&t<20&&!([0,1,4,8,12,18].includes(t))?scene.context+' ':stage>=5&&[30,31,32,39,50,52,55,56,57,59].includes(t)?scene.context+' ':'';
 const q={language:'hi',format,skill:topic.topic,rule:topic.rule,
  rule_usage:'इस नियम का प्रयोग: '+c.cue,
  method:'पहले निर्देश पढ़ें। लक्षित पद या रूप पहचानें। नियम लगाकर पूरा उत्तर जाँचें: “'+c.sentence+'”।',
  explanation:c.why,note:topic.rule+' '+c.why,
  examples:examplePair(t,stage,scene,c),
  common_mistake:'“'+c.wrong[0]+'” को इस प्रसंग में सही न मानें। '+c.why,
  trick:c.cue+' पूरे शब्द और प्रसंग को साथ में देखें।'};
 let solution;
 if(format==='mcq'||format==='fill'){
  q.prompt=intro+c.cue+' रिक्त स्थान भरें: '+gap(c);
  if(format==='fill'){
   q.prompt+=' दिए रूपों में से सही रूप लिखें: '+shuffle([c.answer,...c.wrong],key).join(' / ')+'।';
   q.type='fill';solution={type:'fill',value:c.answer,variants:[c.answer]};
  }else{q.type='mcq';q.options=options(c.answer,c.wrong,key);solution={type:'mcq',value:c.answer};}
 }else if(format==='find_mistake'){
  const wrong=c.wrong[0],parts=[...new Set((c.before+' '+c.after).match(/[\p{L}\p{M}]+/gu)||[])].filter(x=>x!==wrong);
  if(parts.length<3)throw Error('त्रुटि पहचानने के लिए पर्याप्त पद नहीं');
  q.prompt=intro+c.cue+' इस उदाहरण में गलत पद या गलत कथन पहचानें: '+render(c,wrong);
  q.type='mcq';q.options=options(wrong,shuffle(parts,key).slice(0,3),key);solution={type:'mcq',value:wrong};
  q.explanation='“'+wrong+'” की जगह “'+c.answer+'” सही है। '+c.why;
 }else if(format==='correction'){
  q.prompt=intro+c.cue+' दिए हुए अशुद्ध उदाहरण का सही रूप चुनें: '+render(c,c.wrong[0]);
  q.type='mcq';q.options=options(c.sentence,c.wrong.map(x=>render(c,x)),key);solution={type:'mcq',value:c.sentence};
 }else if(format==='arrangement'){
  const p=parts(c);q.prompt=intro+c.cue+' दिए पदों को स्वाभाविक क्रम में लगाकर सही वाक्य बनाएँ: '+shuffle(p,key).join(' / ');
  q.type='arrangement';q.tiles=shuffle(p,key+'tiles');solution={type:'arrangement',value:p};
  q.explanation='सही क्रम: “'+c.sentence+'”। '+c.why;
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
   try{const x=makeCard(t,pool[(scene.index+d*11)%pool.length],i+d*11,stage);
    if(!cards.some(a=>a.answer===x.answer||gap(a)===gap(x)))cards.push(x);
   }catch{}
  }
  if(cards.length<3){
   different=false;cards=[c];
   for(let d=1;d<pool.length&&cards.length<3;d++){
    try{const x=makeCard(t,pool[(scene.index+d*13)%pool.length],i+d*13,stage);
     if(!cards.some(a=>a.sentence===x.sentence||gap(a)===gap(x)))cards.push(x);
    }catch{}
   }
  }
  assert.equal(cards.length,3);
  const pairs=cards.map(x=>[x.cue+' '+gap(x),different?x.answer:x.sentence]);
  q.prompt='“'+topic.topic+'” के तीन उदाहरणों को '+(different?'सही पदों':'पूर्ण सही रूपों')+' से मिलाइए: '+cards.map(x=>gap(x)).join(' / ');
  q.type='matching';q.left=pairs.map(x=>x[0]);q.right=shuffle(pairs.map(x=>x[1]),key);
  solution={type:'matching',value:Object.fromEntries(pairs)};
  q.explanation=cards.map(x=>x.sentence+' — '+x.why).join(' ');
 }else if(format==='transformation'){
  q.prompt=intro+'मूल रूप: “'+c.source+'”। '+c.cue+' नीचे दिया ढाँचा पूरा करके पूरा उत्तर लिखें: '+gap(c);
  q.type='fill';solution={type:'fill',value:c.sentence,variants:[c.sentence]};
  q.explanation='निर्देश के अनुसार सही रूप “'+c.sentence+'” है। '+c.why;
 }else if(format==='reading'){
  q.passage=c.context+' '+c.sentence;
  q.prompt='गद्यांश पढ़िए। '+c.cue+' गद्यांश के अनुसार यह कथन किस पद से पूरा होगा: '+gap(c);
  q.type='mcq';q.options=options(c.answer,c.wrong,key);solution={type:'mcq',value:c.answer};
  q.explanation='गद्यांश में “'+c.sentence+'” दिया है। '+c.why;
 }else if(format==='sentence_creation'){
  q.prompt=intro+c.cue+' इन पदों का उपयोग करके बिना कोई शब्द छोड़े या जोड़े पूरा वाक्य लिखें: '+shuffle(parts(c),key).join(' / ');
  q.type='fill';solution={type:'fill',value:c.sentence,variants:[c.sentence]};
  q.explanation='निर्देशानुसार एक मानक उत्तर: “'+c.sentence+'”। '+c.why;
 }else throw Error(format);
 assert(q.prompt.length>=12&&q.prompt.length<=1000);
 assert(q.examples.length===2&&q.examples[0]!==q.examples[1]);
 const sourceKey=norm(q.prompt+' '+(q.passage||''));
 const operation=norm([topic.topic,format,c.sentence,c.source].join('|'));
 return {sourceKey,operation,core:norm(c.source+' '+c.sentence+' '+c.answer),group:t+'|'+format,item:{id:'coverage-hi-'+sha(sourceKey).slice(0,24),language:'hi',question:q,solution,
  level_number:level,reviewed:false,review_method:null,semantic_key:null,review_status:'pending_independent_editorial_review',
  provenance:{kind:'rule_composed_draft',scene:scene.index,topic:t,stage,construction:operation}}};
}
const generated=[],byLevel={};
for(const l of levels){
 const primary=topics[l.topic],pool=poolFor(l.topic),exampleScene=pool[(l.level*19)%pool.length];
 const scope=[...new Set(levels.slice(l.reviewFrom-1,l.level).map(x=>x.topic))];
 let lessonCard;
 for(let j=0;j<pool.length&&!lessonCard;j++)try{lessonCard=makeCard(l.topic,pool[(exampleScene.index+j)%pool.length],l.level+j,l.phase);}catch{}
 assert(lessonCard,'Lesson has no example '+l.level);
 byLevel[l.level]={...l,topic:primary.topic,scope:scope.map(t=>topics[t].topic),
  lesson:{topic:primary.topic,rule:primary.rule,objective:l.objective,example:primary.example,
   note:'चरण '+l.phase+' / '+l.stages+'। '+l.objective+' '+primary.rule,
   extra_examples:examplePair(l.topic,l.phase,exampleScene,lessonCard)},new_drafts:0};
 for(let k=0;k<formats.length;k++){
  const t=scope[Math.floor(k*scope.length/10)],pool=poolFor(t),format=formats[k];
  let accepted=false,lastError='';
  for(let tries=0;tries<pool.length*10&&!accepted;tries++){
   const i=uses[t]++,scene=pool[(i*37+t*17)%pool.length];
   let r;
   try{r=generate(format,t,scene,i,l.phase,l.level);}
   catch(e){rejections.invalidConstruction++;lastError=String(e.message);continue;}
   if(seen.has(r.sourceKey)){rejections.normalized++;continue;}
   if(seenOps.has(r.operation)){rejections.semanticOperation++;continue;}
   if(near(r.core,r.group)){rejections.lexicalNear++;continue;}
   seen.add(r.sourceKey);seenOps.add(r.operation);add(r.core,r.group);
   generated.push({...r.item,position:k+1});byLevel[l.level].new_drafts++;accepted=true;
  }
  if(!accepted)throw Error('Level '+l.level+' '+format+' '+topics[t].topic+' '+lastError+' '+JSON.stringify(rejections));
 }
}
assert.equal(generated.length,5000);
const manifest={language:'hi',target:31100,coverage_target:5000,new_drafts:generated.length,total_drafts:generated.length,
 reviewed:0,published:0,remaining_to_author:26100,levels_covered:500,
 format_per_level:Object.fromEntries(formats.map(x=>[x,1])),rejected_candidate_attempts:rejections,levels:byLevel,
 limitations:['दस प्रश्नों का प्रारंभिक coverage है; अभी पूर्ण 20-प्रश्न प्रयास नहीं।','नियमों, मूल उदाहरणों और संदर्भों से deterministic draft बनाए गए हैं; स्वतंत्र संपादकीय समीक्षा नहीं हुई।','भाषा, अर्थ, संधि-समास की शुद्धता, विकल्प, काव्य-व्याख्या और कठिनाई की समीक्षा बाकी है।','समान अर्थ वाले प्रश्नों के लिए स्वतंत्र semantic review अभी आवश्यक है।','वाक्य निर्माण और रूपांतरण सीमित स्वीकृत उत्तरों वाले प्रारूप में हैं।','प्रथम mastery test के 20 विषयों में आगे और coverage जोड़ा जाना है।']};
export {generated,manifest,topics,levels};
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const out=resolve(process.argv[2]||'/tmp/brahmastra-hindi-coverage');await mkdir(out,{recursive:true});
 await writeFile(resolve(out,'hindi-coverage-draft.jsonl'),generated.map(x=>JSON.stringify(x)).join('\n')+'\n');
 await writeFile(resolve(out,'hindi-coverage-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 console.log(JSON.stringify({...manifest,levels:undefined}));
}
