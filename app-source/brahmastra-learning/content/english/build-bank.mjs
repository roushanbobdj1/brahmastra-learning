// Build an unpublished bank from the individually authored source.
// No external API, synthetic question expansion, database write or review flag.
import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('.',import.meta.url));
const read=name=>readFile(resolve(dir,name),'utf8');
const rules=JSON.parse(await read('rules.json')), lessons=JSON.parse(await read('lessons.json'));
const mix={mcq:4,fill:3,find_mistake:2,correction:2,arrangement:2,vocabulary:2,matching:1,transformation:1,reading:2,sentence_creation:1};
const list=s=>s?s.split(';').map(x=>x.trim()):[];
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[0-9]+/g,'#').replace(/[\p{P}\p{S}\s]+/gu,' ').trim();
const digest=s=>createHash('sha256').update(s).digest('hex');
const files=(await readdir(dir)).filter(s=>/^level-\d{3}\.txt$/.test(s)).sort();
const all=[], seen=new Set(), byLevel={};
for(const file of files){
 const level=Number(file.slice(6,9)), lesson=lessons[level];
 assert(lesson?.topic && level>=1 && level<=500);
 const rows=[], counts={}, sets=[];
 for(const line of (await read(file)).split('\n').filter(x=>x.trim()&&!x.startsWith('#'))){
  const fields=line.split('|');
  assert(fields.length===6||fields.length===7,`Malformed line ${file}: ${line}`);
  const [format,code,prompt,answer,extra,reason,passage]=fields;
  const r=rules[code]; assert(r && mix[format] && prompt && answer && reason);
  const sourceKey=norm(prompt+' '+(passage||''));
  assert(!seen.has(sourceKey),`Duplicate normalized prompt: ${prompt}`); seen.add(sourceKey);
  const question={...r,language:'en',format,skill:lesson.topic,prompt,explanation:reason,
   method:r.method+' '+reason};
  let solution;
  if(format==='arrangement'){
   question.type='arrangement';question.tiles=list(extra);
   solution={type:'arrangement',value:list(answer)};
   assert.deepEqual([...question.tiles].sort(),[...solution.value].sort());
  }else if(format==='matching'){
   question.type='matching';solution={type:'matching',value:Object.fromEntries(list(answer).map(x=>x.split('=')))};
   question.left=Object.keys(solution.value);question.right=list(extra);
   assert.deepEqual([...question.right].sort(),Object.values(solution.value).sort());
  }else if(['fill','transformation','sentence_creation'].includes(format)){
   question.type='fill';solution={type:'fill',value:answer,variants:[answer,...list(extra)],case_sensitive:code==='proper'||code==='capital'||format==='transformation'||format==='sentence_creation'};
  }else{
   question.type='mcq';const choices=list(extra);
   assert.equal(choices.length,3);
   // Deterministic position rotation; no answer is always the first choice.
   choices.splice(Number.parseInt(digest(sourceKey).slice(0,2),16)%4,0,answer);
   assert.equal(new Set(choices.map(x=>x.trim())).size,4);
   question.options=choices; solution={type:'mcq',value:answer};
  }
  if(format==='reading'){assert(passage?.length>=30);question.passage=passage;}
  else assert(!passage);
  const item={id:'authored-en-'+digest(sourceKey).slice(0,24),language:'en',question,solution,
   level_number:level,position:rows.length+1,reviewed:false,review_method:null,semantic_key:null,
   review_status:'pending_independent_editorial_review'};
  rows.push(item);counts[format]=(counts[format]||0)+1;
 }
 const multiplier=level%100===0?5:level%10===0?4:3;
 assert.equal(rows.length,multiplier*20,`Wrong quantity for ${level}`);
 for(let i=0;i<multiplier;i++){
  const group=rows.slice(i*20,(i+1)*20); const tally={};
  for(const q of group)tally[q.question.format]=(tally[q.question.format]||0)+1;
  assert.deepEqual(tally,mix,`Wrong attempt mix for level ${level}, set ${i+1}`);
  sets.push(group.map(x=>x.id));
 }
 byLevel[level]={count:rows.length,counts,complete_disjoint_sets:sets.length,lesson};
 all.push(...rows);
}
const out=process.argv[2];
if(out && process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const path=resolve(out);await mkdir(path,{recursive:true});
 await writeFile(resolve(path,'english-draft-bank.json'),JSON.stringify(all,null,2)+'\n');
 await writeFile(resolve(path,'english-draft-manifest.json'),JSON.stringify({target:31100,generated:all.length,reviewed:0,published:0,levels:byLevel},null,2)+'\n');
}
export {all,byLevel,norm};
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 console.log(JSON.stringify({generated:all.length,expected:31100,levels:Object.fromEntries(Object.entries(byLevel).map(([k,v])=>[k,{count:v.count,sets:v.complete_disjoint_sets}])),reviewed:0,published:0}));
}
