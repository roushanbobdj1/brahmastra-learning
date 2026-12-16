import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {performance} from 'node:perf_hooks';
import {bootstrapTestDb} from './test-db-bootstrap.mjs';
const config=process.env.BRAHMASTRA_LOAD_DATABASE;
if(!config)throw new Error('This test must run against the disposable local benchmark database.');
const url=new URL(config);
assert.equal(url.protocol,'postgresql:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.port,'54329');assert.equal(url.pathname,'/brahmastra_load');
const require=createRequire(process.env.LOAD_DRIVER_ROOT+'/package.json');
const {Pool}=require('pg');
const pool=new Pool({connectionString:config,max:20,connectionTimeoutMillis:120000,statement_timeout:60000});
const count=Number(process.env.LOAD_LEARNERS??100);
assert([100,250,500,1000].includes(count),'Choose 100, 250, 500 or 1000 logical learners');
const users=Array.from({length:count},(_,i)=>'ee000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const samples=new Map();
const record=(name,elapsed)=>{const list=samples.get(name)||[];list.push(elapsed);samples.set(name,list);};
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function rpc(user,name,sql,args=[]){
 const t=performance.now();const client=await pool.connect();
 try{
  await client.query('begin');
  await client.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.role','authenticated',true)",[user]);
  await client.query('set local role authenticated');
  const result=await client.query(sql,args);
  await client.query('commit');record(name,performance.now()-t);return result.rows[0]?.value;
 }catch(error){await client.query('rollback').catch(()=>{});throw new Error(name+' '+error.message);}
 finally{client.release();}
}
try{
 // Disposable DB must be empty. This guard plus loopback-only address prevents a production benchmark.
 const existing=await pool.query("select to_regclass('auth.users') as existing");
 assert.equal(existing.rows[0].existing,null,'Expected a fresh disposable database');
 await bootstrapTestDb({exec:sql=>pool.query(sql)});
 await pool.query('grant usage on schema auth to authenticated; grant execute on function auth.uid(),auth.role() to authenticated;');
 await pool.query("insert into auth.users(id,email) select x,x::text||'@example.test' from unnest($1::uuid[]) x",[users]);
 await pool.query("insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard) select id,'Load learner '||right(id::text,3),'both','both','Beginner','Master',90,10,true from auth.users");
 const day=(await pool.query("select learning_private.common_today()::text as day")).rows[0].day;
 const news=Array.from({length:10},(_,i)=>({id:i+1,answer:0,en:{question:'Sample news '+(i+1),options:['A','B','C','D']},hi:{question:'Sample news '+(i+1),options:['A','B','C','D']},explanationEn:'Fixture',explanationHi:'Fixture'}));
 const quiz=Array.from({length:10},(_,i)=>({id:'load-'+i,kind:'en',prompt:'Sample quiz '+i,options:['A','B','C','D'],answer:0,explanation:'Fixture'}));
 await pool.query("insert into learning_private.current_affairs_editions(day,status,questions) values($1,'ready',$2::jsonb) on conflict(day) do update set status='ready',questions=excluded.questions",[day,JSON.stringify(news)]);
 await pool.query("insert into learning_private.shared_editions(day,quiz) values($1,$2::jsonb) on conflict(day) do update set quiz=excluded.quiz",[day,JSON.stringify(quiz)]);
 const started=performance.now();
 const results=await Promise.allSettled(users.map(async (user,i)=>{
   await pause(i%25*40);
   const run=(name,sql,args)=>rpc(user,name,sql,args);
   await run('home overview','select public.practice_overview() as value');
   await run('presence','select public.app_presence_heartbeat() as value');
   await run('missions','select public.study_daily_missions() as value');
   const state=await run('begin practice','select public.begin_practice() as value');
   assert.equal(state.attempt.items.length,10);
   assert(state.attempt.items.every(x=>!Object.hasOwn(x,'solution')));
   const resumed=await run('resume practice','select public.practice_overview() as value');
   assert.deepEqual(resumed.attempt.items,state.attempt.items);
   let correct=0;
   for(const item of state.attempt.items){
     const answer=item.options?.[0]??'benchmark answer';
     const grade=await run('answer practice','select public.answer_practice($1,$2,$3::jsonb) as value',[state.attempt.id,item.id,JSON.stringify({value:answer})]);
     if(grade.correct)correct++;
     await pause(100+(i%5)*25);
   }
   const finished=await run('finish practice','select public.finish_practice($1) as value',[state.attempt.id]);
   assert.equal(finished.attempt.score,correct);assert.equal(finished.attempt.finished,true);
   await run('history','select public.practice_history() as value');
   const opened=await run('open news','select public.get_current_affairs() as value');
   assert.equal(opened.questions.length,10);assert(!Object.hasOwn(opened.questions[0],'answer'));
   for(let n=1;n<=10;n++){
     const result=await run('answer news delta','select public.answer_current_affair_delta($1,$2,$3) as value',[day,n,0]);
     assert.equal(result.answered_count,n);assert(!Object.hasOwn(result,'questions'));
     if(n===10)assert(result.timing?.finishedAt);
     await pause(100+(i%5)*25);
   }
   const daily=await run('open daily quiz',"select public.get_daily_quiz('Asia/Kolkata') as value");
   assert.equal(daily.questions.length,10);
   const picks=Object.fromEntries(daily.questions.map(q=>[q.id,0]));
   const score=await run('submit daily quiz','select public.submit_daily_quiz($1,$2::jsonb) as value',[day,JSON.stringify(picks)]);
   assert.equal(score.score,10);
   await run('news podium',"select public.get_challenge_leaderboard_page('current_affairs',0,0) as value");
   await run('quiz podium',"select public.get_challenge_leaderboard_page('daily_quiz',0,25) as value");
   await run('study leaderboard',"select public.study_leaderboard('weekly') as value");
 }));
 const errors=results.filter(r=>r.status==='rejected').map(r=>r.reason?.message??String(r.reason));
 const elapsed=(performance.now()-started)/1000;
 for(const [name,values] of samples){
  const sorted=values.sort((a,b)=>a-b),pct=n=>Math.round(sorted[Math.min(sorted.length-1,Math.ceil(sorted.length*n)-1)]);
  console.log(JSON.stringify({operation:name,requests:values.length,p50_ms:pct(.5),p95_ms:pct(.95),max_ms:Math.round(sorted.at(-1))}));
 }
 console.log(JSON.stringify({logical_learners:count,db_pool:20,success:count-errors.length,errors:errors.length,elapsed_seconds:Number(elapsed.toFixed(2)),rpc_requests:[...samples.values()].reduce((a,v)=>a+v.length,0)}));
 if(errors.length)throw new Error(errors.slice(0,8).join('\n'));
 const newsBoard=await rpc(users[count-1],'final news',"select public.get_challenge_leaderboard_page('current_affairs',$1,25) as value",[count-25]);
 const quizBoard=await rpc(users[count-1],'final quiz',"select public.get_challenge_leaderboard_page('daily_quiz',$1,25) as value",[count-25]);
 assert.equal(newsBoard.total_count,count);assert.equal(quizBoard.total_count,count);
 assert.equal(newsBoard.entries.length,25);assert.equal(quizBoard.entries.length,25);
 assert(newsBoard.my_entry?.mine&&quizBoard.my_entry?.mine);
 console.log('PASS '+count+' concurrent logical learners on isolated PostgreSQL (20 pooled connections); practice, daily news, quiz and separate ranking');
}finally{await pool.end();}
