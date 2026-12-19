import {readFile} from 'node:fs/promises';
const migration=async name=>readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8');
export async function bootstrapLevel(db){
 await db.exec(`
 create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create schema learning_private;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claim.role',true)$$;
 create table auth.users(id uuid primary key);
 create table public.learning_plans(user_id uuid primary key,language text);
 create table learning_private.practice_progress(user_id uuid primary key,current_step int,placed boolean);
 create function learning_private.require_learner(learner uuid) returns void language plpgsql as $$
 begin if learner is null or not exists(select 1 from auth.users where id=learner) then raise exception 'Auth required'; end if; end;$$;
 grant usage on schema auth to authenticated,service_role;
 grant execute on function auth.uid(),auth.role() to authenticated,service_role;
 `);
 const legacy=await migration('20261214190000_practice_steps.sql');
 await db.exec(legacy.slice(legacy.indexOf('create or replace function learning_private.public_item'),legacy.indexOf('create or replace function public.practice_overview')));
 const shuffle=await migration('20261215190000_daily_practice_v3.sql');
 await db.exec(shuffle.slice(shuffle.indexOf('create function learning_private.daily_shuffle'),shuffle.indexOf('revoke all on function learning_private.ensure_daily_four')));
 for(const name of ['20261217160000_five_hundred_level_flow.sql','20261217161000_level_curriculum.sql','20261217162000_level_generation.sql','20261217163000_level_weak_revision.sql','20261218100000_level_authored_feedback.sql','20261218110000_level_retry_history.sql','20261218120000_level_release_capacity.sql','20261218130000_level_limited_release.sql','20261219235000_start_at_level_one.sql']) await db.exec(await migration(name));
}
export const mix={mcq:4,fill:3,find_mistake:2,correction:2,arrangement:2,vocabulary:2,matching:1,transformation:1,reading:2,sentence_creation:1};
// Deliberately synthetic fixtures exclusively used in isolated tests. Never ship
// these into a learner bank, or count their reviewed flags as editorial review.
export function fixtures(level,lang,topic,attempts=2){
 return Object.entries(mix).flatMap(([format,count])=>Array.from({length:count*attempts},(_,i)=>{
  const unique=String.fromCodePoint(0x3400+level*100+i+Object.keys(mix).indexOf(format)*8);
  const id=[level,lang,format,i].join('-');let q={language:lang,format,prompt:'Test fixture unique '+lang+' '+format+' '+unique,skill:topic,
   explanation:'Fixture explanation',rule:'Fixture grammar rule',rule_usage:'Fixture rule usage',method:'Fixture solve method',
   examples:['Fixture example A','Fixture example B'],common_mistake:'Fixture mistake',trick:'Fixture trick'};
  let s;
  if(format==='arrangement'){q={...q,type:'arrangement',tiles:['a','b','c']};s={type:'arrangement',value:['a','b','c']};}
  else if(format==='matching'){q={...q,type:'matching',left:['x','y','z'],right:['a','b','c']};s={type:'matching',value:{x:'a',y:'b',z:'c'}};}
  else if(['fill','transformation','sentence_creation'].includes(format)){q={...q,type:'fill'};s={type:'fill',value:'a valid test sentence',variants:['a valid test sentence']};}
  else {q={...q,type:'mcq',options:['A','B','C','D']};s={type:'mcq',value:'A'};}
  if(format==='reading')q.passage='Fixture passage for testing the reading question display and answers.';
  return {id,language:lang,question:q,solution:s,semantic_key:'test semantic fixture '+id};
 }));
}
export async function seedFixtures(db,levels,attempts,publish=true,languages=['en','hi']){
 for(const level of levels){
  const curr=(await db.query('select curriculum from learning_private.level_catalog where level_number=$1',[level])).rows[0].curriculum;
  for(const lang of languages){
   const rows=fixtures(level,lang,curr[lang].topic,attempts??(level%100===0?5:level%10===0?4:3));
   const scope=(await db.query(`select distinct curriculum->$1::text->>'topic' topic from learning_private.level_catalog where level_number between $2::int and $3::int order by topic`,[lang,curr.reviewFrom,level])).rows.map(x=>x.topic);
   rows.forEach((r,i)=>r.question.skill=scope[i%scope.length]);
   await db.query(`insert into learning_private.level_question_bank(id,language,question,solution,reviewed,review_method,semantic_key,reviewed_at)
    select id,language,question,solution,true,'isolated_fixture',semantic_key,now() from jsonb_to_recordset($1::jsonb) x(id text,language text,question jsonb,solution jsonb,semantic_key text)`,[JSON.stringify(rows)]);
   await db.query(`insert into learning_private.level_questions(level_number,language,position,question_id)
    select $1::int,$2::text,ordinality,x->>'id' from jsonb_array_elements($3::jsonb) with ordinality t(x,ordinality)`,[level,lang,JSON.stringify(rows)]);
  }
  if(publish)await db.query('select public.publish_level($1)',[level]);
 }
}
export function response(item,correct){
 if(!correct)return {value:'invalid fixture answer'};
 if(item.type==='matching')return {value:{x:'a',y:'b',z:'c'}};
 if(item.type==='arrangement')return {value:['a','b','c']};
 return {value:item.type==='fill'?'a valid test sentence':'A'};
}
