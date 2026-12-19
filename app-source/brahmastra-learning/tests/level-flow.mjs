import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {bootstrapLevel,seedFixtures,mix,response,fixtures} from './level-fixtures.mjs';
const db=new PGlite();
const learner='5e6785eb-8dde-49f4-a8a4-3f9adb636772',other='5e6785eb-8dde-49f4-a8a4-3f9adb636773';
const val=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const setRole=async role=>db.query("select set_config('request.jwt.claim.role',$1,false)",[role]);
const setUser=async user=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
async function answer(attempt,targets){
 const per={en:0,hi:0};
 for(const item of attempt.items){
  const good=++per[item.language]<=targets[item.language];
  const r=await val('select public.answer_level($1,$2,$3)',[attempt.id,item.id,response(item,good)]);
  assert.equal(r.correct,good);for(const k of ['explanation','rule','rule_usage','method','examples','common_mistake','trick'])assert(r[k]);
 }
 return val('select public.submit_level($1)',[attempt.id]);
}
function checkMix(attempt,language){
 assert.equal(attempt.items.length,20);
 assert.deepEqual(Object.fromEntries(Object.keys(mix).map(format=>[format,attempt.items.filter(x=>x.format===format).length])),mix);
 if(language==='both')for(const l of ['en','hi'])assert.equal(attempt.items.filter(i=>i.language===l).length,10);
 else assert(attempt.items.every(i=>i.language===language));
 assert(attempt.items.every(i=>!('solution'in i)&&!('explanation'in i)&&!('rule'in i)));
}
try{
 await bootstrapLevel(db);
 assert.equal(await val("select count(*)::int from learning_private.level_catalog where curriculum ? 'en' and curriculum ? 'hi'"),500);
 assert.equal(await val("select count(*)::int from learning_private.level_catalog where assessment='mastery'"),5);
 assert.equal(await val("select count(*)::int from learning_private.level_catalog where assessment='revision'"),45);
 assert.equal(await val("select curriculum->'en'->>'topic' from learning_private.level_catalog where level_number=1"),'Common and proper nouns');
 assert.equal(await val("select entry_grade from learning_private.level_catalog where level_number=1"),'Class 5+');
 await db.query('insert into auth.users values ($1),($2)',[learner,other]);
 await db.query("insert into public.learning_plans values($1,'both'),($2,'en')",[learner,other]);
 await setUser(learner);await setRole('authenticated');
 await assert.rejects(val('select public.level_overview()'),/not released/);
 await setRole('service_role');
 assert.equal(await val('select public.claim_level_generation()'),null);
 await assert.rejects(val('select public.set_level_path_release(true)'),/All 500/);
 await assert.rejects(val('select public.publish_level(1)'),/lacks reviewed/);
 assert.equal(await val('select public.create_master_plus_level()'),501);
 assert.equal(await val('select public.create_master_plus_level()'),502);
 // An older two-attempt bank must not unlock a level under final thresholds.
 assert.equal(await val('select sum(learning_private.level_required_attempts(n)*40)::int from generate_series(1,500) n'),62200);
 for(const [level,attempts,needed] of [[3,2,3],[20,3,4],[200,4,5]]){
  assert.equal(await val('select learning_private.level_required_attempts($1)',[level]),needed);
  await seedFixtures(db,[level],attempts,false);
  await assert.rejects(val('select public.publish_level($1)',[level]),/lacks reviewed/);
  assert.equal(await val('select ready from learning_private.level_catalog where level_number=$1',[level]),false);
 }
 // Limited release is reversible and never bypasses reviewed capacity.
 await assert.rejects(val('select public.set_level_path_limited_release(true)'),/No reviewed complete/);
 await db.exec('begin');
 try{
  await seedFixtures(db,[1],3,false,['en']);
  assert.equal(await val("select learning_private.level_language_ready(1,'en')"),true);
  assert.equal(await val("select learning_private.level_language_ready(1,'hi')"),false);
  await val('select public.set_level_path_limited_release(true)');
  await setRole('authenticated');
  // Both learner must not be served an English-only level.
  await setUser(learner);
  assert.equal((await val('select public.begin_level()')).ready,false);
  assert.equal((await val('select public.begin_level()')).attempt,null);
  await db.exec('savepoint limited_denied');
  await assert.rejects(val('select public.set_level_path_limited_release(false)'),/Service role/);
  await db.exec('rollback to savepoint limited_denied; release savepoint limited_denied');
  await setUser(other);
  const limited=await val('select public.begin_level()');assert.equal(limited.ready,true);checkMix(limited.attempt,'en');
  const limitedNext=await answer(limited.attempt,{en:16,hi:0});
  assert.equal(limitedNext.level,2);assert.equal(limitedNext.ready,false);
  assert.equal((await val('select public.begin_level()')).attempt,null,'unready next level stays closed');
  await setRole('service_role');await val('select public.set_level_path_release(false)');
  assert.equal(await val('select public.level_path_enabled()'),false);
 }finally{await db.exec('rollback');}
 await setUser(learner);await setRole('service_role');
 await seedFixtures(db,[1,10,100,501,502]);
 await seedFixtures(db,[2],3);
 // Only isolated test database: bypass the complete-500 release gate to exercise RPCs.
 await db.exec("update learning_private.level_path_settings set enabled=true");
 await setRole('authenticated');
 const first=(await val('select public.begin_level()')).attempt;checkMix(first,'both');
 assert.equal((await val('select public.begin_level()')).attempt.id,first.id,'active resumes');
 await assert.rejects(val('select public.submit_level($1)',[first.id]),/Answer all/);
 let overview=await answer(first,{en:10,hi:6});
 assert.equal(overview.level,1);assert.equal(overview.attempt.score,16);assert.equal(overview.attempt.passed,false);
 assert(overview.weakTopics.length>0);
 const revision=await val('select public.begin_level_weak_revision()');assert(revision?.item);
 const revisionAnswer=await val('select public.answer_level_weak_revision($1,$2)',[revision.id,response(revision.item,true)]);
 assert.equal(revisionAnswer.correct,true);
 assert.equal((await val('select public.level_overview()')).level,1,'weak revision does not advance level');
 assert.deepEqual(await val('select public.answer_level_weak_revision($1,$2)',[revision.id,response(revision.item,false)]),revisionAnswer);
 await db.query("update public.learning_plans set language='en' where user_id=$1",[learner]);
 const retry=(await val('select public.begin_level()')).attempt;checkMix(retry,'both');
 assert.equal(first.items.filter(i=>retry.items.some(q=>q.id===i.id)).length,0);
 overview=await answer(retry,{en:8,hi:8});assert.equal(overview.level,2);
 const second=(await val('select public.begin_level()')).attempt;checkMix(second,'en');
 overview=await answer(second,{en:15,hi:0});assert.equal(overview.level,2);
 const secondRetry=(await val('select public.begin_level()')).attempt;
 assert.equal(second.items.filter(i=>secondRetry.items.some(q=>q.id===i.id)).length,0);
 overview=await answer(secondRetry,{en:15,hi:0});assert.equal(overview.level,2);
 const secondThird=(await val('select public.begin_level()')).attempt;checkMix(secondThird,'en');
 const alreadySeen=new Set([...second.items,...secondRetry.items].map(q=>q.id));
 assert.equal(alreadySeen.size,40);
 assert(secondThird.items.every(q=>!alreadySeen.has(q.id)),'third attempt must exhaust unseen items first');
 overview=await answer(secondThird,{en:15,hi:0});assert.equal(overview.level,2);
 const secondFourth=(await val('select public.begin_level()')).attempt;checkMix(secondFourth,'en');
 assert.deepEqual(secondFourth.items.map(q=>q.id).sort(),second.items.map(q=>q.id).sort(),'exhausted bank uses least recently seen per quota');
 overview=await answer(secondFourth,{en:16,hi:0});assert.equal(overview.level,3);
 assert.equal((await val('select public.submit_level($1)',[secondFourth.id])).level,3,'idempotent submit');
 // Checkpoint levels enforce the same threshold; failed revision/mastery cannot advance.
 for(const level of [10,100]){
  await db.query('update learning_private.level_progress set current_level=$1 where user_id=$2',[level,learner]);
  const state=await val('select public.begin_level()');assert.equal(state.assessment,level===100?'mastery':'revision');checkMix(state.attempt,'en');
  overview=await answer(state.attempt,{en:15,hi:0});assert.equal(overview.level,level);
  const next=(await val('select public.begin_level()')).attempt;overview=await answer(next,{en:16,hi:0});assert.equal(overview.level,level+1);
 }
 await db.query('insert into learning_private.practice_progress values($1,31,true)',[other]);
 await setUser(other);overview=await val('select public.level_overview()');assert.equal(overview.level,1);assert.equal(overview.mappedLevel,1);
 assert.equal(await val('select current_step from learning_private.practice_progress where user_id=$1',[other]),31);
 assert.equal(await val('select learning_private.map_legacy_level(151,true)'),1);assert.equal(await val('select learning_private.map_legacy_level(150,false)'),1);
 await assert.rejects(val('select public.answer_level($1,$2,$3)',[first.id,first.items[0].id,response(first.items[0],true)]),/No active/);
 await setRole('service_role');await db.exec('select public.set_level_generation(true)');
 const job=await val('select public.claim_level_generation()');assert.equal(job.phase,'generate');
 assert.equal(job.level,3);assert.equal(job.needed,mix[job.format],'generator requests the missing third-attempt quota');
 await db.query('select public.stage_level_generation($1,$2,$3,$4)',[job.id,null,'quota_wait',600]);
 assert.equal(await val('select public.claim_level_generation()'),null,'quota backoff prevents new jobs');
 await db.exec("update learning_private.level_generation_jobs set retry_at=now()-interval '1 second'");
 const resumed=await val('select public.claim_level_generation()');assert.equal(resumed.id,job.id);
 const draft=fixtures(job.level,job.language,job.curriculum[job.language].topic).find(f=>f.question.format===job.format);
 // This test draft is not learner content.
 await db.query('select public.stage_level_generation($1,$2)',[job.id,JSON.stringify([draft])]);
 const review=await val('select public.claim_level_generation()');assert.equal(review.phase,'review');
 const result=await val('select public.finish_level_generation($1,$2)',[job.id,JSON.stringify([{index:0,approved:false,semanticKey:'test rejected candidate'}])]);
 assert.equal(result.rejected,1);assert.equal(result.reviewed,0);
 await db.exec("update learning_private.level_generation_jobs set retry_at=now()-interval '1 second'");
 const acceptedJob=await val('select public.claim_level_generation()');
 const draft2=fixtures(acceptedJob.level,acceptedJob.language,acceptedJob.curriculum[acceptedJob.language].topic).find(f=>f.question.format===acceptedJob.format);
 // The under-capacity level already contains ordinary fixtures; use a new
 // distinct prompt instead of reusing a seeded item and hitting the unique key.
 draft2.question.prompt='Isolated generation acceptance candidate: novel grammar task for worker regression.';
 await db.query('select public.stage_level_generation($1,$2)',[acceptedJob.id,JSON.stringify([draft2])]);
 await val('select public.claim_level_generation()');
 const accepted=await val('select public.finish_level_generation($1,$2)',[acceptedJob.id,JSON.stringify([{index:0,approved:true,semanticKey:'isolated fixture accepted semantic key'}])]);
 assert.equal(accepted.reviewed,1);assert.equal(accepted.levelReady,false);
 assert.equal(await val("select count(*)::int from learning_private.level_question_bank where review_method='independent_ai_structural_v1'"),1);
 const report=await val('select public.level_generation_report()');assert.equal(report.generated,2);assert.equal(report.rejected,1);assert.equal(report.reviewed,1);
 await db.exec('select public.set_level_generation(false); select public.set_level_path_release(false)');
 await setRole('authenticated');await assert.rejects(val('select public.level_overview()'),/not released/);
 console.log('PASS: 500 lesson blueprints; 62,200 capacity gate; all formats; 10/10; 16/20 and 8/10; three disjoint retries and least-recent reuse; checkpoint gating; idempotency; Level 1 entry with legacy history preserved; quota pause; rejected drafts; no answer leak.');
}finally{await db.close();}
