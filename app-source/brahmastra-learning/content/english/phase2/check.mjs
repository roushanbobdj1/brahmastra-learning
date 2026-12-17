import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {bootstrapLevel,mix} from '../../../tests/level-fixtures.mjs';
import {bank as old,levels,topics} from '../coverage/build.mjs';
const dir=resolve(process.argv[2]||'content/english/phase2/drafts');
const read=async name=>readFile(resolve(dir,name));
const files=await readdir(dir);
let generated;
if(files.includes('drafts.jsonl')) generated=(await read('drafts.jsonl')).toString().trim().split('\n').map(JSON.parse);
else {
 const m=JSON.parse((await read('snapshot-manifest.json')).toString());
 generated=[];
 for(const s of m.shards){
  const data=await read(s.file);const raw=gunzipSync(data);assert.equal(createHash('sha256').update(data).digest('hex'),s.gzip_sha256);
  assert.equal(createHash('sha256').update(raw).digest('hex'),s.uncompressed_sha256);
  const items=raw.toString().trim().split('\n').map(JSON.parse);assert.equal(items.length,s.count);generated.push(...items);
 }
}
const manual=(await readFile(new URL('../../phase2-manual/drafts.jsonl',import.meta.url),'utf8')).trim().split('\n').map(JSON.parse).filter(x=>x.language==='en');
const added=[...manual,...generated],bank=[...old,...added];
assert.equal(old.length,5150);assert.equal(manual.length,25);assert.equal(generated.length,12950);assert.equal(added.length,12975);assert.equal(bank.length,18125);
assert.equal(new Set(bank.map(x=>x.id)).size,bank.length);
const formats=Object.keys(mix),phaseMix={normal:[5,4,3,3,2,2,1,2,2,1],revision:[7,5,4,4,3,3,2,1,4,2],mastery:[9,7,4,4,4,4,2,3,5,3]};
const counts={},caps={};
let completeCheckpointTopics=0;
for(let l=1;l<=500;l++){
 const type=l%100===0?'mastery':l%10===0?'revision':'normal';
 const a=added.filter(x=>x.level_number===l),all=bank.filter(x=>x.level_number===l);
 const g=phaseMix[type];
 assert.equal(a.length,l<=3?0:g.reduce((a,b)=>a+b,0),'level '+l);
 if(l>3)for(let j=0;j<formats.length;j++)assert.equal(a.filter(x=>x.question.format===formats[j]).length,g[j],l+' '+formats[j]);
 const capacity=Math.min(...formats.map(f=>Math.floor(all.filter(x=>x.question.format===f).length/mix[f])));
 caps[capacity]=(caps[capacity]||0)+1;
 counts[all.length]=(counts[all.length]||0)+1;
 if(l%10===0){
  const scope=new Set(levels.slice(levels[l-1].reviewFrom-1,l).map(x=>topics[x.topic].topic));
  assert([...scope].every(t=>all.some(x=>x.question.skill===t)),'missing checkpoint topic '+l);
  completeCheckpointTopics++;
 }
}
for(const x of bank){
 assert.equal(x.language,'en');assert.equal(x.reviewed,false);assert(x.question.note?.trim());
 if(x.id.startsWith('phase2-en-'))assert.equal(x.difficulty,x.level_number);
}
const db=new PGlite();
try{
 await bootstrapLevel(db);
 const curriculum=(await db.query('select level_number,curriculum from learning_private.level_catalog where level_number<=500 order by level_number')).rows;
 assert.equal(curriculum.length,500);
 for(let i=0;i<500;i++){const c=curriculum[i],l=levels[i];assert.equal(c.curriculum.en.topic,topics[l.topic].topic);assert.equal(c.curriculum.complexity.withinTopic,l.phase);assert.equal(+c.curriculum.reviewFrom,l.reviewFrom);assert.equal(+c.curriculum.difficulty,i+1);}
 const failures=[],duplicates=[],keys=new Map(); let shape=0,scope=0,grade=0,caseChecks=0,casePass=0,gradeGood=0,gradeBad=0;
 for(let j=0;j<bank.length;j+=200){
  const chunk=bank.slice(j,j+200);
  const result=await db.query(`select x.id,learning_private.level_question_valid(x.question,x.solution) shape,
   learning_private.level_prompt_key(x.question) prompt_key,
   exists(select 1 from learning_private.level_catalog c,learning_private.level_catalog s
   where c.level_number=x.level_number and s.level_number between (c.curriculum->>'reviewFrom')::int and c.level_number
   and s.curriculum->'en'->>'topic'=x.question->>'skill') scope
   from jsonb_to_recordset($1::jsonb) x(id text,level_number int,question jsonb,solution jsonb)`,[JSON.stringify(chunk)]);
  for(const r of result.rows){
   if(r.shape===true)shape++;else failures.push({id:r.id,issue:'shape'});
   if(r.scope===true)scope++;else failures.push({id:r.id,issue:'scope'});
   if(keys.has(r.prompt_key))duplicates.push({id:r.id,prior:keys.get(r.prompt_key)});
   else keys.set(r.prompt_key,r.id);
  }
  const tests=chunk.map(({id,question,solution})=>({id,solution,good:{value:solution.value},bad:{value:question.type==='mcq'?question.options.find(x=>x!==solution.value):question.type==='arrangement'?[...solution.value].reverse():question.type==='matching'?Object.fromEntries(Object.keys(solution.value).map((k,i)=>[k,Object.values(solution.value)[(i+1)%Object.keys(solution.value).length]])):'not the answer'}}));
  const grades=await db.query(`select id,learning_private.level_grade_item(solution,good) as good,learning_private.level_grade_item(solution,bad) as bad from jsonb_to_recordset($1::jsonb) x(id text,solution jsonb,good jsonb,bad jsonb)`,[JSON.stringify(tests)]);
  for(const r of grades.rows){if(r.good===true)gradeGood++;else failures.push({id:r.id,issue:'correct_grade'});if(r.bad===false)gradeBad++;else failures.push({id:r.id,issue:'incorrect_grade'});}
  const caps=chunk.filter(x=>x.solution.case_sensitive&&typeof x.solution.value==='string'&&x.solution.value!==x.solution.value.toLowerCase()).map(({id,solution})=>({id,solution,bad:{value:solution.value.toLowerCase()}}));
  const checked=await db.query(`select id,learning_private.level_grade_item(solution,bad) as bad from jsonb_to_recordset($1::jsonb) x(id text,solution jsonb,bad jsonb)`,[JSON.stringify(caps)]);
  caseChecks+=caps.length;
  for(const r of checked.rows){if(r.bad===false)casePass++;else failures.push({id:r.id,issue:'case_sensitive'});}
  grade+=tests.length*2;
 }
 const report={old:old.length,manual:manual.length,generated:generated.length,phase2:added.length,total:bank.length,levels:500,counts,caps,completeCheckpointTopics,shape,scope,sqlNormalizedUnique:keys.size,gradeChecks:grade,gradeGood,gradeBad,caseChecks,casePass,failures,duplicates,reviewed:0,published:0};
 console.log(JSON.stringify(report));
 assert.equal(failures.length,0);assert.equal(duplicates.length,0);
}finally{await db.close();}
