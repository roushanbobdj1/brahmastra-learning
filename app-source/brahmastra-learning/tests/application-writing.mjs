import {allowsBrowserOrigin} from '../supabase/functions/_shared/browser-origin.ts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import ts from 'typescript';
import * as course from '../supabase/functions/_shared/application-course.ts';

assert.equal(course.applicationCount, 50);
for (const language of ['en', 'hi']) {
  const catalog = Array.from({ length: 50 }, (_, index) => course.applicationLesson(index + 1, language));
  assert.equal(new Set(catalog.map(lesson => lesson.title)).size, 50);
  assert.equal(new Set(catalog.map(lesson => lesson.scenario)).size, 50);
  assert.ok(catalog.every(lesson => lesson.recipient && lesson.guidance && lesson.body));
}

const learner = '5e6785eb-8dde-49f4-a8a4-3f9adb636772';
const otherLearner = 'be5f1be5-c116-4b8e-a3ee-27c424a2ec2a';
const db = new PGlite();
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key,is_anonymous boolean not null default false);
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
    create function auth.role() returns text language sql stable as
      $$select current_setting('request.jwt.claim.role', true)$$;
    create function auth.jwt() returns jsonb language sql stable as
      $$select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)$$;
    create schema learning_private;
    create schema cron;
    create table cron.job(jobname text primary key,schedule text,command text);
    create function cron.schedule(text,text,text) returns integer language sql
      as $$insert into cron.job values ($1,$2,$3) on conflict(jobname) do update set schedule=excluded.schedule returning 1$$;
    insert into auth.users values ('${learner}'), ('${otherLearner}');
  `);
  const aiSchema = await readFile(new URL('../supabase/migrations/20261215180000_smart_ai_engine.sql', import.meta.url), 'utf8');
  await db.exec(aiSchema.slice(aiSchema.indexOf('create table learning_private.smart_gemini_limits'), aiSchema.indexOf('create function public.reserve_smart_gemini')));
  const migrations = ['20261215040000_application_writing.sql','20261216194000_application_writing_queue.sql','20261216195000_expand_writing_grading_capacity.sql','20261217070000_fast_writing_queue_acknowledgement.sql','20261217071000_raise_writing_daily_guard.sql'];
  for (const migration of migrations) {
    await db.exec(await readFile(new URL('../supabase/migrations/'+migration, import.meta.url), 'utf8'));
  }
  const source = await readFile(new URL('../supabase/functions/application-writing/index.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText
    .replace(/^import [\s\S]*?;\n/gm, '');
  let handler;
  let appOrigin = 'https://app.test';
  const Deno = {
    env: { get: key => ({APP_ORIGIN:appOrigin,SUPABASE_URL:'https://db.test',SUPABASE_SERVICE_ROLE_KEY:'service',SUPABASE_ANON_KEY:'anon',EDITORIAL_CRON_SECRET:'test-cron'})[key] },
    serve: callback => { handler = callback; },
  };
  const methods = {
    enqueue_application_writing_authenticated: ['submission_id','writing_language','writing_level','writing_draft'],
    claim_application_writing_batch: ['batch_limit'],
    finish_application_writing_job: ['job_id','claim_token','outcome','grading_result','retry_at'],
  };
  const createClient = (_url, _key, options={}) => ({
    async rpc(name, args = {}) {
      assert(Object.hasOwn(methods,name));
      if (name === 'enqueue_application_writing_authenticated') {
        const token = options.global?.headers?.Authorization;
        if (token !== 'Bearer valid') return {error:{code:'PGRST301'}};
        await db.query("select set_config('request.jwt.claim.sub',$1,false)",[learner]);
        await db.query("select set_config('request.jwt.claims','{}',false)");
      }
      const params=methods[name].map(key=>args[key]);
      const { rows }=await db.query('select public.'+name+'('+params.map((_,i)=>'$'+(i+1)).join(',')+') as value',params);
      return { data:rows[0].value };
    },
  });
  let calls = 0;
  let content = 29;
  let upstream = 200;
  const gemini = (_feature, _model, _url, init) => {
    calls++;
    const prompt = JSON.parse(init.body);
    assert.match(prompt.systemInstruction.parts[0].text, /untrusted answer text/);
    if(upstream!==200) return Response.json({error:'test'},{status:upstream,headers:{'Retry-After':'180'}});
    const marks = { format: 25, content, language: 23, tone: 12 };
    const feedback = Object.fromEntries(course.rubricKeys.map(key => [key, 'Feedback']));
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ marks, feedback }) }] } }] });
  };
  new Function('allowsBrowserOrigin','Deno', 'createClient', 'routedGeminiFetch', 'hasGeminiKey', 'assessmentThinking', ...Object.keys(course), code)(
    allowsBrowserOrigin, Deno, createClient, gemini, () => true, () => ({}), ...Object.values(course),
  );
  const submit = (language, level, requestId=randomUUID(), token='valid', draft='An independently written application') =>
    handler(new Request('https://app.test/application-writing', {
      method:'POST', headers:{Origin:'https://app.test',Authorization:'Bearer '+token},
      body:JSON.stringify({language,level,requestId,draft}),
    }));
  const work = (secret='test-cron') => handler(new Request('https://app.test/application-writing', {
    method:'POST', headers:{'x-editorial-cron':secret},
  })).then(r=>r.json());
  const stored = async id => (await db.query(
    "select *, available_at > now()+interval '2 minutes' delayed from learning_private.application_writing_jobs where id=$1",[id]
  )).rows[0];
  const makeReady = id => db.query('update learning_private.application_writing_jobs set available_at=now() where id=$1',[id]);

  appOrigin = 'https://roushanbobdj1.github.io';
  const preflight = origin => handler(new Request('https://app.test/application-writing', { method:'OPTIONS',headers:{Origin:origin} }));
  for (const origin of [appOrigin, 'https://webbuildix.online']) {
    const response = await preflight(origin);
    assert.equal(response.status,204);
    assert.equal(response.headers.get('access-control-allow-origin'),origin);
  }
  assert.equal((await preflight('https://other.test')).status,403);
  appOrigin = 'https://app.test';
  assert.equal((await preflight('https://webbuildix.online')).status,403);

  assert.equal((await submit('en',1,randomUUID(),'invalid')).status,401);
  assert.equal((await submit('en',2)).status,409);
  assert.deepEqual(await work('wrong-secret'),{error:'auth'});
  const requestId=randomUUID();
  const submitted=await submit('en',1,requestId);
  assert.equal(submitted.status,202);
  const job=await submitted.json();
  assert.deepEqual(await (await submit('en',1,requestId)).json(),job);
  assert.deepEqual(await (await submit('en',1,randomUUID(),'valid','Changed draft')).json(),{error:'active'});
  assert.equal(calls,0,'HTTP acknowledgement must not wait for the provider');

  upstream=429;
  assert.deepEqual(await work(),{processed:true,outcome:'throttled'});
  assert.equal((await stored(job.id)).failures,0,'Quota deferral must not consume failure retries');
  assert.deepEqual(await work(),{processed:false});
  assert.equal(calls,1);
  const pause=await db.query("select resume_after>now()+interval '2 minutes' delayed from learning_private.application_writing_queue_state");
  assert.equal(pause.rows[0].delayed,true,'Provider Retry-After applies to all jobs');
  await db.exec("update learning_private.application_writing_queue_state set resume_after='-infinity'");

  upstream=503;
  assert.deepEqual(await work(),{processed:true,outcome:'retry'});
  assert.equal((await stored(job.id)).delayed,true,'A 503 Retry-After is honored');
  assert.equal((await stored(job.id)).failures,1);
  assert.deepEqual(await work(),{processed:false});
  await makeReady(job.id);

  upstream=200;
  assert.deepEqual(await work(),{processed:true,outcome:'graded'});
  const below=await stored(job.id);
  assert.equal(below.result.score,89);
  assert.equal(below.result.passedLevels,0);
  assert.equal(below.draft,null);
  assert.equal((await submit('en',1,requestId)).status,200,'A request replay after grading returns the same job');

  content=30;
  const pass=await (await submit('en',1)).json();
  assert.deepEqual(await work(),{processed:true,outcome:'graded'});
  assert.equal((await stored(pass.id)).result.passedLevels,1);
  assert.equal((await submit('hi',2)).status,409);

  const invalid=await (await submit('hi',1)).json();
  content=36;
  for (let attempt=0;attempt<4;attempt++){
    await makeReady(invalid.id);
    await work();
  }
  assert.equal((await stored(invalid.id)).status,'failed','Malformed output cannot create a grade');
  assert.equal((await stored(invalid.id)).draft,null);

  const recovery=await (await submit('hi',1)).json();
  const firstLease=(await db.query('select public.claim_application_writing_job() as job')).rows[0].job;
  assert.equal(firstLease.id,recovery.id);
  assert.deepEqual(await work(),{processed:false},'An unexpired claim cannot be duplicated');
  await db.query("update learning_private.application_writing_jobs set lease_until=now()-interval '1 second' where id=$1",[recovery.id]);
  assert.deepEqual(await work(),{processed:false},'An expired claim waits before retrying');
  await makeReady(recovery.id);
  const nextLease=(await db.query('select public.claim_application_writing_job() as job')).rows[0].job;
  assert.notEqual(nextLease.lease,firstLease.lease);
  const stale=(await db.query("select public.finish_application_writing_job($1,$2,'failed') as applied",[recovery.id,firstLease.lease])).rows[0];
  assert.equal(stale.applied,false,'A stale worker cannot settle a reclaimed job');

  await db.query("select public.finish_application_writing_job($1,$2,'failed')",[recovery.id,nextLease.lease]);
  const batchLearners=Array.from({length:6},()=>randomUUID());
  await db.query('insert into auth.users select unnest($1::uuid[])',[batchLearners]);
  for(const id of batchLearners)await db.query("select public.enqueue_application_writing($1,$2,'en',1,'Batch fixture')",[id,randomUUID()]);
  content=30;
  const batch=await work();
  assert.equal(batch.outcomes.length,5);
  assert(batch.outcomes.every(r=>r.processed&&r.outcome==='graded'));
  assert.deepEqual(await work(),{processed:true,outcome:'graded'});
  const completed=await db.query("select count(*)::integer graded from learning_private.application_writing_jobs where user_id=any($1) and status='graded'",[batchLearners]);
  assert.equal(completed.rows[0].graded,6);

  await db.exec("set request.jwt.claim.role='service_role'");
  async function reserve(feature='application-writing',model='gemini-3.1-flash-lite') {
    const { rows } = await db.query("select public.reserve_smart_gemini('shared','learning',$1,$2,1000,true) as admission",[feature,model]);
    return rows[0].admission;
  }
  assert.equal((await reserve('current-affairs-daily')).allowed,true);
  assert.equal((await reserve('current-affairs-daily')).reason,'minute_budget','Other workloads retain their original budget');
  assert.equal((await reserve('application-writing','gemini-unverified')).reason,'minute_budget');
  for(let i=0;i<11;i++)assert.equal((await reserve()).allowed,true);
  assert.equal((await reserve()).reason,'minute_budget','Shared rolling cap includes all workloads');
  await db.exec("insert into learning_private.smart_gemini_calls(pool,account,feature,model,estimated_input,priority) select 'shared','learning','application-writing','gemini-3.1-flash-lite',1000,true from generate_series(1,288)");
  assert.equal((await reserve()).reason,'daily_budget','Daily cap includes the full shared pool');

  await db.exec(`set role authenticated; set request.jwt.claim.sub = '${learner}';`);
  const lookup=await db.query("select public.get_application_writing_job('en',1) as job");
  assert.equal(lookup.rows[0].job.id,pass.id);
  assert(!Object.hasOwn(lookup.rows[0].job,'draft'));
  await assert.rejects(db.query('select public.claim_application_writing_batch(5)'), /permission denied/);
  await db.exec(`set request.jwt.claim.sub = '${otherLearner}';`);
  assert.equal((await db.query("select public.get_application_writing_job('en',1) as job")).rows[0].job,null);
  console.log('PASS application writing: queue acknowledgements, idempotency, private status, quota deferral, bounded retries and guarded grading.');
} finally {
  await db.close();
}
