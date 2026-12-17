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
 console.log('PASS: revised 62k target, paused migration, existing 20-item resume, exact 10/15/20 sizes, 3 fresh retries, 80% overall + bilingual, closed reviewed bank gates, no automatic generation');
}finally{await db.close();}
