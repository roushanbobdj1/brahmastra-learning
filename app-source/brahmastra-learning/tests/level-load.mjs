import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
import {bootstrapLevel,seedFixtures,response} from './level-fixtures.mjs';
const count=100;
const url=process.env.LEVEL_LOAD_DATABASE;
let engine,db,transact,close;
if(url){
 const d=new URL(url);
 assert.equal(d.hostname,'127.0.0.1');assert.equal(d.port,'54329');assert.equal(d.pathname,'/brahmastra_level_load');
 const require=createRequire(process.env.LOAD_DRIVER_ROOT+'/package.json');
 const {Pool}=require('pg');
 const pool=new Pool({connectionString:url,max:20,statement_timeout:60000});
 db={exec:s=>pool.query(s),query:(s,p)=>pool.query(s,p)};
 transact=async work=>{const c=await pool.connect();try{await c.query('begin');const r=await work(c);await c.query('commit');return r;}catch(e){await c.query('rollback');throw e;}finally{c.release();}};
 close=()=>pool.end();engine='PostgreSQL server, 20 pooled connections';
}else{
 const pg=new PGlite();
 db=pg;transact=work=>pg.transaction(work);close=()=>pg.close();engine='PGlite single in-process engine (100 logical students; serialized database transactions)';
}
const users=Array.from({length:count},(_,i)=>'ff000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const metrics=new Map();let failedRequests=0,gradingErrors=0,progressionErrors=0;
async function rpc(user,op,sql,args=[]){
 const start=performance.now();
 try{return await transact(async c=>{
  await c.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.role','authenticated',true)",[user]);
  await c.query("set local role authenticated");
  return Object.values((await c.query(sql,args)).rows[0])[0];
 });}catch(e){failedRequests++;throw e;}finally{const a=metrics.get(op)??[];a.push(performance.now()-start);metrics.set(op,a);}
}
try{
 assert.equal((await db.query("select to_regclass('auth.users') v")).rows[0].v,null);
 await bootstrapLevel(db);
 // Service-role request context uses the same connection, via a transaction.
 await transact(async tx=>{await tx.query("select set_config('request.jwt.claim.role','service_role',true)");await seedFixtures(tx,[1,2]);});
 await db.exec("update learning_private.level_path_settings set enabled=true");
 await db.query("insert into auth.users select x from unnest($1::uuid[]) x",[users]);
 await db.query("insert into public.learning_plans select x,'both' from unnest($1::uuid[]) x",[users]);
 const start=performance.now();
 const results=await Promise.allSettled(users.map(async(user,i)=>{
  const run=(op,sql,args)=>rpc(user,op,sql,args);
  await run('overview','select public.level_overview()');
  let attempt=(await run('begin','select public.begin_level()')).attempt;
  assert.equal(attempt.items.length,20);assert.equal(attempt.items.filter(q=>q.language==='en').length,10);
  const firstIds=new Set(attempt.items.map(q=>q.id));
  for(let round=0;round<2;round++){
   const expectedPass=round===1;
   const seen={en:0,hi:0};let correct=0;
   for(const item of attempt.items){
    const good=++seen[item.language]<=(expectedPass?8:(item.language==='en'?10:6));
    const grade=await run('answer','select public.answer_level($1,$2,$3)',[attempt.id,item.id,response(item,good)]);
    if(grade.correct!==good){gradingErrors++;throw Error('grading mismatch');}
    correct+=Number(grade.correct);
   }
   assert.equal(correct,16);
   const result=await run('submit','select public.submit_level($1)',[attempt.id]);
   if(result.level!==(expectedPass?2:1)){progressionErrors++;throw Error('progression mismatch');}
   if(!expectedPass){
    attempt=(await run('retry','select public.begin_level()')).attempt;
    assert(attempt.items.every(q=>!firstIds.has(q.id)),'retry repeated a question');
   }
  }
  const resume=await run('next','select public.begin_level()');
  assert.equal(resume.level,2);assert.equal(resume.attempt.items.length,20);
 }));
 const failures=results.filter(r=>r.status==='rejected');
 const percentile=(a,p)=>Math.round([...a].sort((x,y)=>x-y)[Math.ceil(a.length*p)-1]);
 for(const [operation,a] of metrics)console.log(JSON.stringify({operation,requests:a.length,p50_ms:percentile(a,.5),p95_ms:percentile(a,.95),max_ms:Math.round(Math.max(...a))}));
 console.log(JSON.stringify({engine,logical_students:count,successful:count-failures.length,failed_students:failures.length,
  failed_requests:failedRequests,grading_errors:gradingErrors,progression_errors:progressionErrors,
  requests:[...metrics.values()].reduce((n,a)=>n+a.length,0),seconds:Number(((performance.now()-start)/1000).toFixed(2))}));
 assert.equal(failures.length,0,failures.slice(0,3).map(f=>String(f.reason)).join('; '));
}finally{await close();}
