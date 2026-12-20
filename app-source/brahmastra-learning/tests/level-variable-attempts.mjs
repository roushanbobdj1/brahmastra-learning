import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { bootstrapLevel,fixtures,response,seedFixtures } from './level-fixtures.mjs';
const db=new PGlite(),migration=await readFile(new URL('../supabase/migrations/20261218140000_level_variable_attempts.sql',import.meta.url),'utf8');
const service=()=>db.exec("select set_config('request.jwt.claim.role','service_role',false)");
async function user(level,lang,id){
 const u='10000000-0000-4000-8000-'+String(id).padStart(12,'0');
 await db.query('insert into auth.users values($1)',[u]);await db.query('insert into public.learning_plans values($1,$2)',[u,lang]);
 await db.query('insert into learning_private.level_progress(user_id,current_level) values($1,$2)',[u,level]);
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role','authenticated',false)",[u]);
 return u;
}
const rpc=async (name,...a)=>(await db.query('select public.'+name+'('+a.map((_,i)=>'$'+(i+1)).join(',')+') result',a)).rows[0].result;
const begin=()=>rpc('begin_level');
async function finish(a,correct){
 for(const [i,q] of a.items.entries())await rpc('answer_level',a.id,q.id,JSON.stringify(response(q,correct(q,i))));
 return rpc('submit_level',a.id);
}
async function seed(level,n,languages=['en','hi'],reviewed=true){
 const curr=(await db.query('select curriculum from learning_private.level_catalog where level_number=$1',[level])).rows[0].curriculum;
 for(const lang of languages){
  const rows=fixtures(level,lang,curr[lang].topic,Math.ceil(n/20));
  // Select one from every format first, then fill the exact quota.
  const groups=new Map();for(const r of rows){const f=r.question.format;if(!groups.has(f))groups.set(f,[]);groups.get(f).push(r);}
  const picked=[];while(picked.length<n){for(const g of groups.values())if(g.length&&picked.length<n)picked.push(g.shift());}
  const scope=(await db.query('select distinct curriculum->$1::text->>\'topic\' topic from learning_private.level_catalog where level_number between $2::int and $3::int order by topic',[lang,curr.reviewFrom,level])).rows.map(x=>x.topic);
  picked.forEach((r,i)=>r.question.skill=scope[i%scope.length]);
  // Synthetic, isolated fixture approval is not an approval of actual content.
  await db.query('insert into learning_private.level_question_bank(id,language,question,solution,reviewed,review_method,semantic_key,reviewed_at) select id,language,question,solution,$2::boolean,\'isolated_fixture\',semantic_key,now() from jsonb_to_recordset($1::jsonb) x(id text,language text,question jsonb,solution jsonb,semantic_key text)',[JSON.stringify(picked),reviewed]);
  await db.query('insert into learning_private.level_questions(level_number,language,position,question_id) select $1::int,$2::text,ordinality,x->>\'id\' from jsonb_array_elements($3::jsonb) with ordinality t(x,ordinality)',[level,lang,JSON.stringify(picked)]);
 }
}
try{
 await bootstrapLevel(db);await service();
 // Existing 20-question attempt must survive migration and use snapshot grading.
 await seedFixtures(db,[1],3,false,['en']);await rpc('set_level_path_limited_release',true);
 const oldUser=await user(1,'en',1),old=(await begin()).attempt;assert.equal(old.items.length,20);
 await assert.rejects(()=>db.exec(migration),/Pause both practice release/);await db.exec('rollback');
 await service();await rpc('set_level_path_release',false);await db.exec(migration);
 const settings=(await db.query('select enabled,limited_enabled,generation_enabled from learning_private.level_path_settings')).rows[0];
 assert.deepEqual(settings,{enabled:false,limited_enabled:false,generation_enabled:false});
 const cfg=(await db.query('select sum(learning_private.level_bank_target(n))::int sum, array_agg(distinct learning_private.level_attempt_size(n) order by learning_private.level_attempt_size(n)) sizes from generate_series(1,500) n')).rows[0];
 assert.equal(cfg.sum,31000);assert.deepEqual(cfg.sizes,[10,15,20]);
 await assert.rejects(()=>rpc('set_level_path_release',true),/All 500/);
 // Closed bank gates: unreviewed records and underfilled inventories.
 await seed(2,40,['en'],false);await seed(3,39,['en']);
 for(const level of [2,3])assert.equal((await db.query("select learning_private.level_language_ready($1,'en') ready",[level])).rows[0].ready,false);
 await seed(100,40);await seed(101,50);await seed(200,50);await seed(201,60);await seed(400,70);await seed(401,90);await seed(500,90);
 for(const level of [100,101,200,201,400,401,500])assert.equal(await rpc('publish_level',level),true);
 await rpc('set_level_path_limited_release',true);await assert.rejects(()=>rpc('set_level_path_release',true),/All 500/);
 // Active pre-migration 20-question attempt preserved even with 10-item new policy.
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role','authenticated',false)",[oldUser]);
 assert.equal((await begin()).attempt.id,old.id);const complete=await finish(old,(_,i)=>i<16);assert.equal(complete.level,2);
 // Three fresh failed attempts before reusing questions; threshold 8/10.
 await user(100,'en',2);const seen=new Set();
 for(let retry=0;retry<3;retry++){
  const a=(await begin()).attempt;assert.equal(a.items.length,10);
  for(const item of a.items){assert(!seen.has(item.id));seen.add(item.id);}
  const next=await finish(a,(_,i)=>i<7);assert.equal(next.level,100);assert.equal(next.attempt.passed,false);
 }
 const a=(await begin()).attempt;assert.equal(a.items.length,10);for(const i of a.items)assert(!seen.has(i.id));assert.equal((await finish(a,(_,i)=>i<8)).level,101);
 // Odd/even 15-question bilingual split and 80% each language.
 await user(201,'both',3);const b=(await begin()).attempt;assert.equal(b.items.length,15);assert.equal(b.items.filter(x=>x.language==='en').length,8);assert.equal(b.items.filter(x=>x.language==='hi').length,7);
 let hi=0;assert.equal((await finish(b,q=>q.language==='en'||++hi<=4)).attempt.passed,false);
 const b2=(await begin()).attempt;assert(!b2.items.some(q=>b.items.some(x=>x.id===q.id)));
 const c=await finish(b2,()=>true);assert.equal(c.level,202);
 await user(400,'both',4);const even=(await begin()).attempt;assert.equal(even.items.filter(x=>x.language==='en').length,7);assert.equal(even.items.filter(x=>x.language==='hi').length,8);
 // Expert 20; partial submission fails; 16/20 pass.
 await user(401,'hi',5);const expert=(await begin()).attempt;assert.equal(expert.items.length,20);await assert.rejects(()=>rpc('submit_level',expert.id),/Answer all 20/);
 assert.equal((await finish(expert,(_,i)=>i<16)).level,402);
 await assert.rejects(()=>rpc('set_level_path_limited_release',true));
 await service();await rpc('set_level_path_release',false);
 // Generation remains off until separately enabled; its new quota matches missing bank.
 assert.equal(await rpc('claim_level_generation'),null);
 await rpc('set_level_generation',true);
 const job=await rpc('claim_level_generation');
 assert.equal(job.level,1);assert.equal(job.language,'hi');assert.equal(job.needed,8);
 await rpc('set_level_generation',false);
 // Upgrade the isolated level schema with the same release columns and review ledger.
 const readSql = name => readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
 const unified = await readSql('20261218150000_unified_level_learning');
 await db.exec(unified.slice(0,unified.indexOf('-- Unified 500-level')));
 const ledger = await readSql('20261218170000_independent_level_review_quota_guard');
 await db.exec(ledger.slice(0,ledger.indexOf('create or replace function public.claim_level_bank_review')));
 await db.exec(`
   create table learning_private.weekly_quizzes(user_id uuid,week_start date,questions jsonb,result jsonb,primary key(user_id,week_start));
   create table public.profiles(user_id uuid,timezone text);
   create function learning_private.common_today() returns date language sql as $$select current_date$$;
   create function learning_private.require_editor() returns void language plpgsql as $$begin return; end$$;
 `);
 await db.exec(await readSql('202612140023_gemini_usage'));
 await db.exec(await readSql('20261220133000_backend_consistency'));
 await db.exec("select public.record_gemini_call('practice-review','gemini-test',200,5,3,8)");
 assert.equal((await db.query("select total_tokens::int n from learning_private.gemini_usage where feature='practice-review'")).rows[0].n,8);
 assert.equal((await db.query("select has_table_privilege('authenticated','learning_private.playable_level_questions','select') allowed")).rows[0].allowed,false);
 await db.exec(`
   update learning_private.level_question_bank set owner_release_selected=true;
   update learning_private.level_path_settings set enabled=true, owner_draft_release=true;
   update learning_private.level_catalog set ready=true where level_number=2;
 `);
 await user(2,'en',19);
 const draft=(await begin()).attempt;
 assert.equal(draft.items.length,10);
 assert.equal((await db.query("select count(*)::int n from learning_private.level_question_bank where reviewed and id=any($1::text[])",[draft.items.map(i=>i.id)])).rows[0].n,0);
 await db.exec(`
   with batch as (insert into learning_private.level_bank_review_batches(level_number,language,items) values(2,'en','[{}]') returning id)
   insert into learning_private.level_bank_review_results(question_id,batch_id,content_hash,outcome,reason)
   select q.id,batch.id,'fixture','flagged','test' from batch cross join learning_private.playable_level_questions q where q.level_number=2 limit 31;
 `);
 assert.equal((await begin()).attempt.id,draft.id);
 const report=await rpc('admin_level_overview');
 assert.equal(report.coverage.find(x=>x.level===2).en,9);
 assert.equal((await finish(draft,()=>false)).ready,false);
 assert.equal((await begin()).attempt.id,draft.id);
 await db.exec('update learning_private.level_path_settings set owner_draft_release=false');
 assert.equal((await db.query('select count(*)::int n from learning_private.playable_level_questions where level_number=2')).rows[0].n,0);
 const switching=await user(100,'en',20);
 const first=(await begin()).attempt;
 await db.query("update public.learning_plans set language='hi' where user_id=$1",[switching]);
 assert.equal((await begin()).attempt.id,first.id);
 await finish(first,()=>false);
 const retry=(await begin()).attempt;
 assert.equal(retry.language,'hi');
 assert.ok(retry.items.every(q=>q.language==='hi'));
 const weeklyUser=await user(401,'en',21);
 await finish((await begin()).attempt,()=>true);
 const excluded=(await db.query(`
   insert into learning_private.level_bank_review_results(question_id,batch_id,content_hash,outcome,reason)
   select q.id,(select id from learning_private.level_bank_review_batches limit 1),'fixture','flagged','test'
   from learning_private.playable_level_questions q where q.level_number=401 and q.language='en'
     and q.question->>'type'='mcq' limit 1 returning question_id`)).rows[0].question_id;
 const weekly=(await db.query("select learning_private.level_weekly_quiz($1,'Asia/Kolkata') result",[weeklyUser])).rows[0].result;
 assert.equal(weekly.questions.length,30);
 assert.ok(weekly.questions.every(q=>q.id!==excluded && !('answer' in q)));
 // Owner releases remain playable while reviewed replacements are generated.
 await db.exec(await readSql('20261220160000_owner_bank_repair_generation'));
 await db.exec("update learning_private.level_path_settings set owner_draft_release=true,enabled=true");
 await service();await rpc('set_level_generation',true);
 const repair=await rpc('claim_level_generation');
 assert.equal(repair.repair,true);
 assert.equal(repair.level,2);
 assert.equal(repair.language,'en');
 const flagged=(await db.query(`select b.* from learning_private.level_bank_review_results r
   join learning_private.level_question_bank b on b.id=r.question_id
   join learning_private.level_questions a on a.question_id=b.id
   where r.outcome='flagged' and b.owner_release_selected and a.level_number=$1
   and b.language=$2 and b.question->>'format'=$3 and b.question->>'skill'=$4
   order by a.position limit 1`,[repair.level,repair.language,repair.format,repair.preferredSkill])).rows[0];
 assert.ok(flagged);
 const original=await db.query("select count(*)::int n from learning_private.level_question_bank where owner_release_selected");
 const newQuestion={...flagged.question,prompt:flagged.question.prompt+' Fresh replacement practice fixture'};
 await rpc('stage_level_generation',repair.id,JSON.stringify([{question:newQuestion,solution:flagged.solution}]));
 const review=await rpc('claim_level_generation');
 assert.equal(review.phase,'review');assert.equal(review.id,repair.id);
 const done=await rpc('finish_level_generation',repair.id,JSON.stringify([{index:0,approved:true,semanticKey:'unique replacement fixture independent reasoning'}]));
 assert.equal(done.reviewed,1);
 const oldRow=(await db.query("select owner_release_selected from learning_private.level_question_bank where id=$1",[flagged.id])).rows[0];
 assert.equal(oldRow.owner_release_selected,false);
 assert.equal((await db.query("select count(*)::int n from learning_private.level_question_bank where owner_release_selected")).rows[0].n,original.rows[0].n);
 assert.equal((await db.query("select count(*)::int n from learning_private.playable_level_questions where level_number=2 and language='en'")).rows[0].n,10);
 assert.equal((await db.query("select count(*)::int n from learning_private.level_bank_review_results where question_id=$1 and outcome='flagged'",[flagged.id])).rows[0].n,1);
 assert.equal((await db.query("select items from learning_private.level_attempts where id=$1",[draft.id])).rows[0].items.length,10);
 await rpc('set_level_generation',false);
 console.log('PASS owner bank repair: approved replacement, exact selection count, flagged history preserved');
 console.log('PASS owner-selected practice, review quarantine, saved attempts, language switch and usage totals');
 console.log('PASS: revised 62k target, paused migration, existing 20-item resume, exact 10/15/20 sizes, 3 fresh retries, 80% overall + bilingual, closed reviewed bank gates, no automatic generation');
}finally{await db.close();}
