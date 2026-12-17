import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {bootstrapLevel} from '../../tests/level-fixtures.mjs';
import {all,byLevel,norm} from './build-bank.mjs';
const db=new PGlite();
try {
 await bootstrapLevel(db);
 const invalid=(await db.query(`select id from jsonb_to_recordset($1::jsonb) x(id text,question jsonb,solution jsonb)
 where learning_private.level_question_valid(question,solution) is distinct from true`,[JSON.stringify(all)])).rows;
 assert.deepEqual(invalid,[]);
 const wrongScope=(await db.query(`select x.id from jsonb_to_recordset($1::jsonb) x(id text,level_number int,question jsonb)
 join learning_private.level_catalog c using(level_number) where question->>'skill'<>c.curriculum->'en'->>'topic'`,[JSON.stringify(all)])).rows;
 assert.deepEqual(wrongScope,[]);
 const dupes=(await db.query(`select learning_private.level_prompt_key(question) k,count(*) from jsonb_to_recordset($1::jsonb) x(question jsonb)
 group by k having count(*)>1`,[JSON.stringify(all)])).rows;
 assert.deepEqual(dupes,[]);
 // Exercise the real grading function against every answer and a known incorrect response.
 const tests=all.map(({id,question,solution})=>({id,solution,good:{value:solution.value},
  bad:{value:question.type==='mcq'?question.options.find(x=>x!==solution.value):'not the answer'}}));
 const failures=(await db.query(`select id from jsonb_to_recordset($1::jsonb) x(id text,solution jsonb,good jsonb,bad jsonb)
  where learning_private.level_grade_item(solution,good) is distinct from true
     or learning_private.level_grade_item(solution,bad) is distinct from false`,[JSON.stringify(tests)])).rows;
 assert.deepEqual(failures,[]);
 const caseTests=all.filter(x=>x.solution.case_sensitive && x.solution.value!==x.solution.value.toLowerCase())
  .map(({id,solution})=>({id,solution,bad:{value:solution.value.toLowerCase()}}));
 assert.deepEqual((await db.query(`select id from jsonb_to_recordset($1::jsonb) x(id text,solution jsonb,bad jsonb)
  where learning_private.level_grade_item(solution,bad) is distinct from false`,[JSON.stringify(caseTests)])).rows,[]);
 const tokens=s=>new Set(norm(s).split(' '));
 const suspects=[];
 for(let i=0;i<all.length;i++)for(let j=0;j<i;j++){
  const a=tokens(all[i].question.prompt+' '+(all[i].question.passage||'')),b=tokens(all[j].question.prompt+' '+(all[j].question.passage||''));
  const sim=[...a].filter(x=>b.has(x)).length/new Set([...a,...b]).size;
  if(sim>0.88)suspects.push({a:all[j].id,b:all[i].id,score:sim});
 }
 console.log(JSON.stringify({drafts:all.length,levels:Object.keys(byLevel).length,sql_shape_passed:all.length,scope_passed:all.length,normalized_duplicates:dupes.length,lexical_similarity_flags:suspects,reviewed:0,published:0,correct_and_incorrect_grading_checks:tests.length*2,case_sensitive_checks:caseTests.length}));
} finally {await db.close();}
