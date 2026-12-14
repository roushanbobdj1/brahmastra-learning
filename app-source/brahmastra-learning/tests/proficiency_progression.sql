-- Run as postgres against a disposable, seeded database with all migrations.
begin;
insert into auth.users(id,email) values
 ('b0000000-0000-4000-8000-000000000001','proficiency-one@example.test'),
 ('b0000000-0000-4000-8000-000000000002','proficiency-two@example.test');
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
values ('b0000000-0000-4000-8000-000000000001','Both tracks','both','both','Foundation','Master',90,20,false),
 ('b0000000-0000-4000-8000-000000000002','Other learner','en','both','Foundation','Master',90,20,false);
select set_config('request.jwt.claim.sub','b0000000-0000-4000-8000-000000000001',true);

-- Fixtures model trusted service grading, never learner-supplied scores.
create function pg_temp.pass_band(learner uuid, track_key text, band text)
returns void language plpgsql as $$
declare ids text[]; item text;
begin
  select array_agg(id order by position) into ids from public.lessons where data->>'track'=track_key and data->>'level'=band;
  -- Already completed historical work avoids creating new study-day completions in the fixture.
  foreach item in array ids[1:2] loop
    insert into public.lesson_progress values(learner,item,current_date,now()) on conflict do nothing;
    insert into learning_private.listening_checks(user_id,lesson_id,correct) values(learner,item,true) on conflict(user_id,lesson_id) do update set correct=true;
  end loop;
  insert into public.lesson_attempts(user_id,lesson_id,answer,status,score) values(learner,ids[1],repeat('valid answer ',5),'passed',80);
  insert into public.speaking_attempts(user_id,lesson_id,feedback)
    values(learner,ids[1],'{"understandable":true,"pronunciation":80,"fluency":80,"content":80}');
  insert into learning_private.level_practice(user_id,track,level,skill,result)
    select learner,track_key,band,skill,'{"percent":80}' from unnest(array['reading','grammar','vocabulary']) skill;
end;
$$;

do $$
declare learner uuid:=auth.uid(); path jsonb; reservation jsonb; again jsonb; items jsonb; public_items jsonb;
  attempt uuid; graded jsonb; key text; task_count int; names text[]:=array['Foundation','Intermediate','Advanced','Master'];
begin
  -- 90 completed days do not unlock a higher level or terminate remedial study.
  insert into learning_private.study_days(user_id,number,target_minutes,assigned_on,completed_on)
    select learner,n,20,current_date-91+n,current_date-91+n from generate_series(1,90) n;
  perform public.get_study_course();
  if not exists(select 1 from learning_private.study_days where user_id=learner and number=91 and completed_on is null)
    then raise exception 'Duration incorrectly stopped proficiency study'; end if;
  if exists(select 1 from learning_private.study_tasks t join public.lessons l on l.id=t.lesson_id
    where t.user_id=learner and l.data->>'level'<>'Foundation') then raise exception 'Time unlocked higher level'; end if;
  if learning_private.unlocked_level(learner,'en')<>'Foundation' then raise exception 'Wrong entry level'; end if;
  begin
    perform public.reserve_tutor_attempt(learner,'en-clarify',repeat('Answer ',10));
    raise exception 'Higher-level tutor bypass';
  exception when raise_exception then if sqlerrm<>'Complete the previous lesson first' then raise; end if; end;
  -- A legacy pending higher-level assignment is removed, while history is retained.
  insert into learning_private.study_tasks(user_id,day_number,position,lesson_id,minutes) values(learner,91,99,'en-clarify',8);
  perform public.get_study_course();
  if exists(select 1 from learning_private.study_tasks where user_id=learner and lesson_id='en-clarify') then raise exception 'Legacy assignment bypass'; end if;
  if (select count(*) from learning_private.study_days where user_id=learner and completed_on is not null)<>90 then raise exception 'History changed'; end if;
  begin
    update public.learning_plans set start_level='Master' where user_id=learner;
    raise exception 'Settings bypass';
  exception when raise_exception then if sqlerrm<>'Pass current-level proficiency before raising the starting level' then raise; end if; end;
  -- Readiness and pending reservations are idempotent, and keys are private.
  reservation:=public.reserve_level_practice(learner,'en','grammar');
  attempt:=(reservation->>'id')::uuid;
  select jsonb_agg(jsonb_build_object('id','q'||n,'skill','grammar','lessonId','en-ask',
    'prompt','Choose a correct sentence for situation '||n,'options',jsonb_build_array('Option A','Option B','Option C','Option D'),
    'answer',0,'explanation','The first option applies the lesson pattern correctly.')) into items from generate_series(1,5) n;
  public_items:=public.publish_level_practice(attempt,items);
  if public_items#>'{0,answer}' is not null or public_items#>'{0,explanation}' is not null then raise exception 'Answer key exposed'; end if;
  again:=public.reserve_level_practice(learner,'en','grammar');
  if again->>'id'<>reservation->>'id' or not (again->>'ready')::boolean then raise exception 'Unfinished practice was replaced'; end if;
  begin
    perform public.publish_level_practice(attempt,jsonb_set(items,'{0,lessonId}','"en-clarify"'));
    -- Existing publication is immutable and must simply return the original questions.
    if public_items is distinct from public.publish_level_practice(attempt,items) then raise exception 'Published practice changed'; end if;
  end;
  perform set_config('request.jwt.claim.sub','b0000000-0000-4000-8000-000000000002',true);
  begin
    perform public.submit_level_practice(attempt,'{"q1":0,"q2":0,"q3":0,"q4":0,"q5":0}');
    raise exception 'Other learner graded practice';
  exception when raise_exception then if sqlerrm<>'Open your skill practice first' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',learner::text,true);
  begin
    perform public.submit_level_practice(attempt,'{"q1":0}');
    raise exception 'Incomplete answers accepted';
  exception when raise_exception then if sqlerrm<>'Choose an answer for each question' then raise; end if; end;
  graded:=public.submit_level_practice(attempt,'{"q1":0,"q2":0,"q3":0,"q4":1,"q5":1}');
  if graded->>'percent'<>'60' then raise exception 'Practice score incorrect'; end if;
  if graded is distinct from public.submit_level_practice(attempt,'{"q1":0,"q2":0,"q3":0,"q4":0,"q5":0}') then raise exception 'Retried submission changed a graded score'; end if;
  if exists(select 1 from jsonb_array_elements(public.study_proficiency()) e where e->>'track'='en' and e->>'level'='Foundation' and (e->>'met')::boolean) then raise exception 'Failed practice passed band'; end if;
  reservation:=public.reserve_level_practice(learner,'en','grammar');
  if reservation->>'id'=attempt::text then raise exception 'Fresh remedial practice unavailable'; end if;
  begin
    perform public.publish_level_practice((reservation->>'id')::uuid,jsonb_set(items,'{0,lessonId}','"en-clarify"'));
    raise exception 'Untaught higher-level questions published';
  exception when raise_exception then if sqlerrm<>'Invalid practice question' then raise; end if; end;
  perform public.publish_level_practice((reservation->>'id')::uuid,items);
  graded:=public.submit_level_practice((reservation->>'id')::uuid,'{"q1":0,"q2":0,"q3":0,"q4":0,"q5":1}');
  if graded->>'percent'<>'80' then raise exception '80 percent practice did not pass'; end if;
  -- Missing one skill keeps the gate closed. A single successful lesson is insufficient.
  perform pg_temp.pass_band(learner,'en','Foundation');
  delete from public.speaking_attempts where user_id=learner;
  if learning_private.unlocked_level(learner,'en')<>'Foundation' then raise exception 'Missing speaking evidence bypass'; end if;
  insert into public.speaking_attempts(user_id,lesson_id,feedback) values(learner,'en-ask','{"understandable":true,"pronunciation":79,"fluency":90,"content":90}');
  if learning_private.unlocked_level(learner,'en')<>'Foundation' then raise exception '79 percent speaking bypass'; end if;
  -- Scope to English here to compare priorities; Hindi is independently unproved.
  update public.learning_plans set language='en' where user_id=learner;
  if learning_private.skill_rank(learner,'Speaking')>=learning_private.skill_rank(learner,'Grammar') then raise exception 'Weak skill not prioritised'; end if;
  update public.learning_plans set language='both' where user_id=learner;
  insert into public.speaking_attempts(user_id,lesson_id,feedback) values(learner,'en-ask','{"understandable":true,"pronunciation":80,"fluency":80,"content":80}');
  if learning_private.unlocked_level(learner,'en')<>'Intermediate' then raise exception 'Passing skills did not unlock Intermediate'; end if;
  if learning_private.unlocked_level(learner,'hi')<>'Foundation' then raise exception 'English evidence unlocked Hindi'; end if;
  if learning_private.level_access(learner,'en-arguments') then raise exception 'Skipped Intermediate gate'; end if;
  path:=public.study_level_path();
  if not exists(select 1 from jsonb_array_elements(path) e where e->>'track'='en' and e->>'level'='Intermediate' and (e->>'unlocked')::boolean) then raise exception 'Wrong displayed path'; end if;
  -- Every gate is sequential, with no day minimum. Master is not granted by duration.
  perform pg_temp.pass_band(learner,'en','Intermediate');
  if learning_private.unlocked_level(learner,'en')<>'Advanced' then raise exception 'Advanced gate failed'; end if;
  perform pg_temp.pass_band(learner,'en','Advanced');
  if learning_private.unlocked_level(learner,'en')<>'Master' then raise exception 'Master gate failed'; end if;
  perform pg_temp.pass_band(learner,'en','Master');
  if not exists(select 1 from jsonb_array_elements(public.study_proficiency()) e where e->>'track'='en' and e->>'level'='Master' and (e->>'met')::boolean) then raise exception 'Target proficiency missing'; end if;
  -- The other learner has no inherited access.
  if learning_private.unlocked_level('b0000000-0000-4000-8000-000000000002','en')<>'Foundation' then raise exception 'Learner isolation failed'; end if;
  perform pg_temp.pass_band('b0000000-0000-4000-8000-000000000002','en','Foundation');
  if learning_private.unlocked_level('b0000000-0000-4000-8000-000000000002','en')<>'Intermediate' then raise exception 'Fast learner was held by day minimum'; end if;
  foreach key in array array['Intermediate','Advanced','Master'] loop
    perform pg_temp.pass_band('b0000000-0000-4000-8000-000000000002','en',key);
  end loop;
  perform learning_private.assign_study_day('b0000000-0000-4000-8000-000000000002');
  if exists(select 1 from learning_private.study_days where user_id='b0000000-0000-4000-8000-000000000002') then raise exception 'Mastered target assigned more required lessons'; end if;
end;
$$;

-- Exercise learner privileges, rather than only postgres/superuser execution.
grant usage on schema auth to authenticated;
set local role authenticated;
select public.study_level_path();
select public.study_proficiency();
do $$
begin
  begin
    perform public.reserve_level_practice(auth.uid(),'en','grammar');
    raise exception 'Learner could reserve trusted service practice';
  exception when insufficient_privilege then null; end;
  begin
    update public.learning_plans set start_level='Master' where user_id=auth.uid();
    raise exception 'Learner settings bypassed Hindi gate';
  exception when raise_exception then if sqlerrm<>'Pass current-level proficiency before raising the starting level' then raise; end if; end;
end;
$$;
reset role;
rollback;
