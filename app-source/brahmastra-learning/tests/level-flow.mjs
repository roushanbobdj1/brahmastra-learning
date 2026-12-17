import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const learner='5e6785eb-8dde-49f4-a8a4-3f9adb636772';
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema learning_private;
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create function auth.role() returns text language sql stable as
      $$select current_setting('request.jwt.claim.role',true)$$;
    create table auth.users(id uuid primary key);
    create table public.learning_plans(user_id uuid primary key,language text);
    create function learning_private.require_learner(learner uuid) returns void language plpgsql as $$
      begin if learner is null or not exists(select 1 from auth.users where id=learner) then
        raise exception 'Auth required';end if;end;$$;
    create function learning_private.grade_item(solution jsonb,response jsonb) returns boolean
      language sql immutable as $$select solution->'value'=response->'value'$$;
    create function learning_private.public_item(q jsonb) returns jsonb
      language sql immutable as $$select q - 'solution'$$;
    insert into auth.users values ('${learner}');
    insert into public.learning_plans values ('${learner}','both');
  `);
  const shuffleMigration=await readFile(new URL('../supabase/migrations/20261215190000_daily_practice_v3.sql',import.meta.url),'utf8');
  const shuffleSql=shuffleMigration.split('create function learning_private.daily_shuffle(q jsonb,sol jsonb,old_item jsonb)')[1]
    .split('revoke all on function')[0];
  await db.exec('create function learning_private.daily_shuffle(q jsonb,sol jsonb,old_item jsonb)'+shuffleSql);
  const sql=await readFile(new URL('../supabase/migrations/20261217160000_five_hundred_level_flow.sql',import.meta.url),'utf8');
  await db.exec(sql);
  assert.equal((await db.query('select count(*)::integer n from learning_private.level_catalog')).rows[0].n,500);
  await db.exec(`set request.jwt.claim.role='authenticated'; set request.jwt.claim.sub='${learner}'`);
  let overview=(await db.query('select public.level_overview() value')).rows[0].value;
  assert.equal(overview.level,1);
  assert.equal(overview.ready,false);
  assert.equal((await db.query('select public.begin_level() value')).rows[0].value.attempt,null);
  await db.exec(`reset request.jwt.claim.role; set request.jwt.claim.role='service_role'`);
  await assert.rejects(db.query('select public.publish_level(1)'),/lacks 20 reviewed/);
  assert.equal((await db.query('select public.create_master_plus_level() value')).rows[0].value,501);
  await assert.rejects(db.query('select public.create_master_plus_level()'),/duplicate key/);
  for(const level of [1,2,501]){
    await db.query(`insert into learning_private.level_question_bank(id,language,question,solution,reviewed)
      select $1||'-'||lang||'-'||n,lang,
        jsonb_build_object('id',$1||'-'||lang||'-'||n,'language',lang,'type','mcq',
          'prompt','Question '||n,'options',jsonb_build_array('A','B','C','D'),
          'explanation','Use this rule','revision','Try another example','rule','Grammar rule',
          'rule_usage','Use in a sentence'),jsonb_build_object('value','A'),true
      from unnest(array['en','hi']) lang cross join generate_series(1,20) n`,[level]);
    await db.query(`insert into learning_private.level_questions(level_number,language,position,question_id)
      select $1::integer,lang,n,$1::text||'-'||lang||'-'||n
      from unnest(array['en','hi']) lang cross join generate_series(1,20) n`,[level]);
    if(level<=2) assert.equal((await db.query('select public.publish_level($1) value',[level])).rows[0].value,true);
  }
  await db.exec(`set request.jwt.claim.role='authenticated'`);
  overview=(await db.query('select public.begin_level() value')).rows[0].value;
  const first=overview.attempt;
  assert.equal(first.items.length,20);
  assert.equal(first.items.filter(i=>i.language==='en').length,10);
  assert.equal(first.items.filter(i=>i.language==='hi').length,10);
  for(const [index,item] of first.items.entries()){
    const response={value:index<17?'A':'B'};
    await db.query('select public.answer_level($1,$2,$3)',[first.id,item.id,response]);
  }
  overview=(await db.query('select public.submit_level($1) value',[first.id])).rows[0].value;
  assert.equal(overview.level,1);
  assert.equal(overview.attempt.score,17);
  assert.equal(overview.attempt.passed,false);
  await db.exec(`update public.learning_plans set language='en' where user_id='${learner}'`);
  const retry=(await db.query('select public.begin_level() value')).rows[0].value.attempt;
  assert.notEqual(retry.id,first.id);
  assert.equal(retry.language,'both');
  assert.deepEqual(new Set(retry.items.map(i=>i.id)),new Set(first.items.map(i=>i.id)));
  const previousItems=new Map(first.items.map(i=>[i.id,i]));
  assert(retry.items.every(i=>i.options.indexOf('A')!==previousItems.get(i.id).options.indexOf('A')),
    'Correct option moves on retry');
  const perLanguage={en:0,hi:0};
  for(const item of retry.items){
    perLanguage[item.language]++;
    await db.query('select public.answer_level($1,$2,$3)',[retry.id,item.id,
      {value:perLanguage[item.language]<=9?'A':'B'}]);
  }
  overview=(await db.query('select public.submit_level($1) value',[retry.id])).rows[0].value;
  assert.equal(overview.level,2,'A passed level opens immediately on the same day');
  assert.equal(overview.ready,true);
  const second=(await db.query('select public.begin_level() value')).rows[0].value.attempt;
  assert.equal(second.items.length,20);
  assert(second.items.every(i=>i.language==='en'));
  await db.exec(`set request.jwt.claim.role='service_role'`);
  assert.equal((await db.query('select public.publish_level(501) value')).rows[0].value,true);
  assert.equal((await db.query('select count(*)::integer n from learning_private.level_catalog')).rows[0].n,501);
  assert.equal((await db.query("select count(*)::integer n from learning_private.level_questions")).rows[0].n,120);
  console.log('PASS 500-level flow: unpublished gate, 20 questions, 10+10 languages, 90% retry, same-day advancement.');
} finally {await db.close();}
