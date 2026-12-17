import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {bootstrapLevel} from '../../../tests/level-fixtures.mjs';
import {generated,bank,manifest,levels,topics} from './build.mjs';
assert.equal(bank.length,5150);
assert.equal(generated.length,4970);
assert.equal(new Set(bank.map(x=>x.id)).size,bank.length);
const by=new Map();
for(const x of bank){
 assert.equal(x.language,'en');assert.equal(x.reviewed,false);
 assert.equal(x.semantic_key,null);assert.equal(x.review_method,null);
 if(!by.has(x.level_number))by.set(x.level_number,[]);
 by.get(x.level_number).push(x);
}
assert.equal(by.size,500);
for(let l=1;l<=500;l++){
 const items=by.get(l);
 assert.equal(items.length,l<=3?60:10);
 assert.equal(new Set(items.map(x=>x.question.format)).size,10);
 if(l>3)assert.equal(new Set(items.map(x=>x.position)).size,10);
}
const db=new PGlite();
try{
 await bootstrapLevel(db);
 const actualCurr=(await db.query('select level_number,curriculum from learning_private.level_catalog where level_number<=500 order by level_number')).rows;
 assert.equal(actualCurr.length,500);
 for(let i=0;i<500;i++){
  const c=actualCurr[i],l=levels[i];
  assert.equal(c.curriculum.en.topic,topics[l.topic].topic);
  assert.equal(c.curriculum.complexity.withinTopic,l.phase);
  assert.equal(+c.curriculum.reviewFrom,l.reviewFrom);
 }
 const invalid=[],badScope=[],badGrade=[],badCase=[],keys=new Set();let caseChecks=0,grammarChecks=0;
 for(let j=0;j<bank.length;j+=200){
  const chunk=bank.slice(j,j+200);
  const result=await db.query(`select x.id,
   learning_private.level_question_valid(x.question,x.solution) shape,
   learning_private.level_prompt_key(x.question) prompt_key,
   exists(select 1 from learning_private.level_catalog c,learning_private.level_catalog s
   where c.level_number=x.level_number and s.level_number between (c.curriculum->>'reviewFrom')::int and c.level_number
   and s.curriculum->'en'->>'topic'=x.question->>'skill') scope
   from jsonb_to_recordset($1::jsonb) x(id text,level_number int,question jsonb,solution jsonb)`,[JSON.stringify(chunk)]);
  for(const r of result.rows){if(r.shape!==true)invalid.push(r.id);if(r.scope!==true)badScope.push(r.id);
   assert(!keys.has(r.prompt_key),'Duplicate SQL normalized prompt '+r.id);keys.add(r.prompt_key);}
  const tests=chunk.map(({id,question,solution})=>({id,solution,good:{value:solution.value},
   bad:{value:question.type==='mcq'?question.options.find(x=>x!==solution.value):
    question.type==='arrangement'?[...solution.value].reverse():
    question.type==='matching'?Object.fromEntries(Object.keys(solution.value).map((k,i)=>[k,Object.values(solution.value)[(i+1)%Object.keys(solution.value).length]])):
    'not the answer'}}));
  const grades=await db.query(`select id from jsonb_to_recordset($1::jsonb) x(id text,solution jsonb,good jsonb,bad jsonb)
  where learning_private.level_grade_item(solution,good) is distinct from true
  or learning_private.level_grade_item(solution,bad) is distinct from false`,[JSON.stringify(tests)]);
  badGrade.push(...grades.rows.map(x=>x.id));grammarChecks+=tests.length*2;
  const caps=chunk.filter(x=>x.solution.case_sensitive&&typeof x.solution.value==='string'&&x.solution.value!==x.solution.value.toLowerCase()).map(({id,solution})=>({id,solution,bad:{value:solution.value.toLowerCase()}}));
  const checked=await db.query(`select id from jsonb_to_recordset($1::jsonb) x(id text,solution jsonb,bad jsonb)
   where learning_private.level_grade_item(solution,bad) is distinct from false`,[JSON.stringify(caps)]);
  caseChecks+=caps.length;badCase.push(...checked.rows.map(x=>x.id));
 }
 const report={total_drafts:bank.length,new_drafts:generated.length,covered_levels:by.size,
  sql_shape_passed:bank.length-invalid.length,sql_scope_passed:bank.length-badScope.length,
  normalized_unique:keys.size,correct_and_incorrect_grading_checks:grammarChecks,
  case_sensitive_grading_checks:caseChecks,invalid,badScope,badGrade,badCase,
  rejected_candidate_attempts:manifest.rejected_candidate_attempts,reviewed:0,published:0};
 console.log(JSON.stringify(report));
 assert.deepEqual(invalid,[]);assert.deepEqual(badScope,[]);assert.deepEqual(badGrade,[]);assert.deepEqual(badCase,[]);
} finally {await db.close();}
