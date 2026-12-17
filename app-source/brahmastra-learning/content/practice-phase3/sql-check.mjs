import { PGlite } from '@electric-sql/pglite';
import { bootstrapLevel } from '../../tests/level-fixtures.mjs';
import { readFile,writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const lang=process.argv[2],name=lang==='en'?'english':'hindi';
assert(['en','hi'].includes(lang));
const {bank,generated,levels,topics}=await import('../'+name+'/coverage/build.mjs');
const baseline=bank||generated;
const manual=(await readFile(new URL('../phase2-manual/drafts.jsonl',import.meta.url),'utf8')).trim().split('\n').map(JSON.parse).filter(x=>x.language===lang);
const sha=x=>createHash('sha256').update(x).digest('hex');
async function snapshot(phase){
 const dir=new URL('../'+name+'/'+phase+'/drafts/',import.meta.url);
 const manifest=JSON.parse(await readFile(new URL('snapshot-manifest.json',dir),'utf8')),rows=[];
 for(const f of manifest.shards){
  const gz=await readFile(new URL(f.file,dir)),raw=gunzipSync(gz);
  assert.equal(sha(gz),f.gzip_sha256);assert.equal(sha(raw),f.uncompressed_sha256);
  const part=raw.toString().trim().split('\n').map(JSON.parse);assert.equal(part.length,f.count);rows.push(...part);
 }
 return {rows,manifest};
}
const p2=await snapshot('phase2'),p3=await snapshot('phase3'),rows=[...baseline,...manual,...p2.rows,...p3.rows];
const reserve=new Set(p3.manifest.reserve_ids);const issues=[], seen=new Map();
const fullReplacementIds=new Set(process.argv[5]?(await readFile(process.argv[5],'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse).map(x=>x.id):[]);
// Dry-run only: optional unapproved editorial proposal overlay, never status changes.
if(process.argv[4]){
 const proposals=(await readFile(process.argv[4],'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse).filter(x=>x.language===lang&&!fullReplacementIds.has(x.id));
 const byId=new Map(rows.map(r=>[r.id,r])),applied=new Set();
 for(const p of proposals){
  const r=byId.get(p.id);
  assert(r&&!reserve.has(p.id)&&!applied.has(p.id),'invalid proposal id '+p.id);
  assert.equal(p.review_status,'pending_editorial_review');
  assert.equal(p.reviewed,false);
  assert.equal(r.question.format,'vocabulary');
  assert.equal(sha(r.question.prompt),p.original_prompt_sha256,'stale proposal '+p.id);
  r.question={...r.question,prompt:p.proposed_prompt,...(p.proposed_options?{options:p.proposed_options}:{})};
  applied.add(p.id);
 }
 console.log(JSON.stringify({language:lang,dryRunProposals:applied.size,approved:0,published:0}));
}
// Full replacement dry-run; canonical UTF-8 JSON hash pins original Q and S.
if(process.argv[5]){
 const canonical=x=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
 const replacements=(await readFile(process.argv[5],'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse).filter(x=>x.language===lang);
 const byId=new Map(rows.map(r=>[r.id,r])),applied=new Set();
 for(const p of replacements){
  const r=byId.get(p.id);
  assert(r&&!reserve.has(p.id)&&!applied.has(p.id),'invalid replacement id '+p.id);
  assert.equal(p.review_status,'pending_editorial_review');assert.equal(p.reviewed,false);
  assert.equal(sha(canonical({question:r.question,solution:r.solution})),p.original_content_sha256,'stale replacement '+p.id);
  assert.equal(p.level_number,r.level_number);
  for(const field of ['language','skill','format','type'])assert.equal(p.proposed_question[field],r.question[field],field);
  r.question=p.proposed_question;r.solution=p.proposed_solution;applied.add(p.id);
 }
 console.log(JSON.stringify({language:lang,dryRunReplacements:applied.size,approved:0,published:0}));
}
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[0-9०-९]+/gu,'#').replace(/[\p{P}\p{S}\s]+/gu,' ').trim();
const flag=(r,issue,detail)=>issues.push({id:r.id,level:r.level_number,issue,...(detail?{detail}:{})});
const db=new PGlite();
let structural=0,scope=0,correct=0,incorrect=0;
try{
 await bootstrapLevel(db);
 for(let i=0;i<rows.length;i+=150){
  const chunk=rows.slice(i,i+150);
  const input=chunk.map(r=>({
   id:r.id,level_number:r.level_number,question:r.question,solution:r.solution,
   good:{value:r.solution.value},bad:{value:r.question.type==='mcq'?r.question.options.find(o=>o!==r.solution.value):r.question.type==='arrangement'?[...r.solution.value].reverse():r.question.type==='matching'?Object.fromEntries(Object.keys(r.solution.value).map((x,i)=>[x,Object.values(r.solution.value)[(i+1)%Object.keys(r.solution.value).length]])):'not the answer'}
  }));
  const result=await db.query(`select x.id,learning_private.level_question_valid(x.question,x.solution) shape,
   learning_private.level_prompt_key(x.question) prompt_key,
   learning_private.level_grade_item(x.solution,x.good) good,
   learning_private.level_grade_item(x.solution,x.bad) bad,
   exists(select 1 from learning_private.level_catalog c,learning_private.level_catalog s
    where c.level_number=x.level_number and s.level_number between (c.curriculum->>'reviewFrom')::int and c.level_number
    and s.curriculum->$2::text->>'topic'=x.question->>'skill') scope
   from jsonb_to_recordset($1::jsonb) x(id text,level_number int,question jsonb,solution jsonb,good jsonb,bad jsonb)`,[JSON.stringify(input),lang]);
  for(let j=0;j<chunk.length;j++){
   const r=chunk[j],x=result.rows[j];
   assert.equal(x.id,r.id);
   if(x.shape===true)structural++;else flag(r,'shape');
   if(x.scope===true)scope++;else flag(r,'scope');
   if(x.good===true)correct++;else flag(r,'correct_grade');
   if(x.bad===false)incorrect++;else flag(r,'incorrect_grade');
   if(seen.has(x.prompt_key))flag(r,'sql_normalized_duplicate',seen.get(x.prompt_key));else seen.set(x.prompt_key,r.id);
   const ans=typeof r.solution.value==='string'?norm(r.solution.value):'';
   if(r.question.format==='vocabulary'&&ans&&(' '+norm(r.question.prompt)+' ').includes(' '+ans+' '))flag(r,'vocabulary_answer_visible');
   if(r.provenance?.near_similarity_flag)flag(r,'near_similarity_flag');
  }
 }
}finally{await db.close();}
const counts={},selectedCounts={};
for(const x of issues){counts[x.issue]=(counts[x.issue]||0)+1;if(!reserve.has(x.id))selectedCounts[x.issue]=(selectedCounts[x.issue]||0)+1;}
const selected=rows.filter(r=>!reserve.has(r.id));
const coverage=Array.from({length:501},()=>new Set());for(const r of selected)coverage[r.level_number].add(r.question.skill);
const missingScopes=[];
for(const l of levels){
 const expected=[...new Set(levels.slice(l.reviewFrom-1,l.level).map(r=>topics[r.topic].topic))];
 for(const topic of expected)if(!coverage[l.level].has(topic))missingScopes.push({level:l.level,topic});
}
if(process.argv[3])await writeFile(process.argv[3],issues.map(x=>JSON.stringify({...x,reserve:reserve.has(x.id)})).join('\n')+'\n');
const report={missingScopes,language:lang,stored:rows.length,selected:rows.length-reserve.size,structural,scope,correct,incorrect,sqlNormalizedUnique:seen.size,issues:counts,selectedIssues:selectedCounts,reviewed:0,published:0};
console.log(JSON.stringify(report));
if(structural!==rows.length||scope!==rows.length||correct!==rows.length||incorrect!==rows.length||seen.size!==rows.length||missingScopes.length)process.exitCode=1;
