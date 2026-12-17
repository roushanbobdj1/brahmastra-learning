-- Run after migrations and practice-seed.sql in a disposable database.
begin;
do $$
declare s integer; lang text; pool integer; picks jsonb;
begin
  for s in 1..150 loop
    foreach lang in array array['en','hi'] loop
      select count(*) into pool from learning_private.practice_candidates(s,lang);
      if pool<60 then raise exception 'Safe coverage missing: step %, language %, count %',s,lang,pool; end if;
      if exists(select 1 from learning_private.practice_candidates(s,lang) c
        where c.curriculum_day>learning_private.practice_day_limit(s)) then
        raise exception 'Future topic at step %',s; end if;
    end loop;
  end loop;
  if exists(select 1 from learning_private.practice_candidates(1,'en') c
    where c.question->>'type'<>'mcq' or c.curriculum_day>1 or c.source='curated-lexicon') then
    raise exception 'Beginner entry contains unsupported work'; end if;
  if exists(select 1 from learning_private.practice_candidates(1,'en') c
    where c.question->>'prompt' ~* 'observe|confirm|translation|arrange|origin|live in') then
    raise exception 'Beginner entry includes later vocabulary or grammar'; end if;
  if exists(select 1 from learning_private.practice_candidates(1,'hi') c
    where not (c.question->>'policy_version'='3' and c.question->>'reviewed'='true'
          and c.curriculum_day=1 and c.question->>'type'='mcq'
          and c.question->>'prompt' !~* 'मात्रा|हलंत|अक्षर पहचान|स्वर कौन|व्यंजन कौन')) then
    raise exception 'Hindi entry contains an unreviewed or premature topic'; end if;
  if has_function_privilege('anon','learning_private.select_practice_items(uuid,integer,text,integer,boolean)','execute') then
    raise exception 'Internal selector exposed'; end if;
end;
$$;
-- Reseeded copies of the same authored prompt must preserve a saved session.
do $$
declare assigned jsonb; repaired jsonb;
begin
  select jsonb_agg(learning_private.public_item(question) || jsonb_build_object('id',id)) into assigned
  from (select b.* from learning_private.practice_bank b where b.step_number=12 and b.language='en'
    and exists(select 1 from learning_private.practice_candidates(12,'en') c
      where lower(c.question->>'prompt')=lower(b.question->>'prompt') and c.id<>b.id) limit 60) legacy;
  if jsonb_array_length(coalesce(assigned,'[]'))<10 then raise exception 'Missing duplicate-ID resume fixture'; end if;
  repaired := learning_private.refresh_practice_items('00000000-0000-4000-8000-000000000000',12,assigned,'{}');
  if repaired is distinct from assigned then raise exception 'Safe legacy prompt copies changed on resume'; end if;
end;
$$;
-- Hindi-target translations have one correct choice, including in saved attempts.
do $$
declare hindi_row record; hindi_item jsonb; english_item jsonb; assigned jsonb; repaired jsonb; options jsonb;
  learner uuid := '00000000-0000-4000-8000-000000000000';
begin
  select * into strict hindi_row from learning_private.practice_candidates(30,'en')
    where question->>'type'='translation' and solution->>'value' ~ '[ऀ-ॿ]'
      and not learning_private.practice_translation_requires_hindi_typing(question,solution)
    order by id limit 1;
  select learning_private.public_item(question) || jsonb_build_object('id',id)
    into strict english_item from learning_private.practice_candidates(30,'hi')
    where question->>'type'='translation' and source='curated-lexicon' order by id limit 1;

  hindi_item := learning_private.public_item(hindi_row.question-'options') || jsonb_build_object('id',hindi_row.id);
  assigned := jsonb_build_array(hindi_item,english_item);
  repaired := learning_private.refresh_practice_items(learner,30,assigned,'{}');
  if repaired is distinct from assigned then
    raise exception 'Eligible saved translations were replaced';
  end if;
  options := learning_private.public_practice_items(repaired,'saved-attempt')->0->'options';
  if coalesce(jsonb_array_length(options),0)<3
    or (select count(*) from jsonb_array_elements_text(options) option
      where learning_private.grade_item(hindi_row.solution,jsonb_build_object('value',option)))<>1
    or coalesce(jsonb_array_length(english_item->'options'),0)<>4 then
    raise exception 'Translation answer format is wrong: options %, correct %, english %', coalesce(jsonb_array_length(options),0), (select count(*) from jsonb_array_elements_text(coalesce(options,'[]'::jsonb)) option where learning_private.grade_item(hindi_row.solution,jsonb_build_object('value',option))), coalesce(jsonb_array_length(english_item->'options'),0);
  end if;

  -- A missing or ambiguous choice set must never fall back to Hindi typing.
  if not learning_private.practice_translation_requires_hindi_typing(
    hindi_row.question || jsonb_build_object('options',jsonb_build_array(
      hindi_row.solution->>'value',regexp_replace(hindi_row.solution->>'value','[.।]$','')
    )),hindi_row.solution) then
      raise exception 'A choice set with two accepted spellings was eligible';
  end if;
  update learning_private.practice_bank set question=question-'options'
    where question->>'type'='translation' and question->>'prompt'=hindi_row.question->>'prompt';
  if exists(select 1 from learning_private.practice_candidates(30,'en')
    where question->>'prompt'=hindi_row.question->>'prompt') then
    raise exception 'Hindi-target translation without choices was eligible';
  end if;
  repaired := learning_private.refresh_practice_items(learner,30,assigned,'{}');
  if jsonb_array_length(repaired)<>2 or repaired->1 is distinct from english_item
    or repaired->0->>'id'=hindi_row.id then
      raise exception 'A saved Hindi typing question was not replaced safely';
  end if;
  if learning_private.refresh_practice_items(learner,30,assigned,jsonb_build_object(
    hindi_row.id,jsonb_build_object('correct',true)
  )) is distinct from assigned then
    raise exception 'A previously answered translation changed';
  end if;
end;
$$;
-- A model's self-declared beginner label cannot bypass the review requirement.
insert into learning_private.practice_bank(id,step_number,language,question,solution,source,published)
values ('test-hard-ai',1,'en','{"type":"mcq","prompt":"Explain the counterfactual implication.","options":["A","B"],"explanation":"x","revision":"x","policy_version":2,"curriculum_day":1,"skill":"advanced-logic"}',
  '{"type":"mcq","value":"A"}','gemini',false);
do $$
begin
  if exists(select 1 from learning_private.practice_candidates(1,'en') where id='test-hard-ai') then
    raise exception 'Unreviewed AI reached a beginner'; end if;
end;
$$;
insert into auth.users(id,email) values ('b2000000-0000-4000-8000-000000000001','smart-test@example.test');
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
values ('b2000000-0000-4000-8000-000000000001','Smart Test','en','both','Beginner','Master',90,60,false);
select set_config('request.jwt.claim.sub','b2000000-0000-4000-8000-000000000001',true);
do $$
declare active jsonb; item jsonb; result jsonb; before_items jsonb; learner uuid := auth.uid(); s integer; lang text;
  selected integer; distinct_prompts integer;
begin
  foreach s in array array[1,2,10,11,30,31,60,61,100,101,150] loop
    foreach lang in array array['en','hi'] loop
      select count(*),count(distinct question->>'prompt') into selected,distinct_prompts
        from learning_private.select_practice_items(learner,s,lang,60);
      if selected<>60 or distinct_prompts<>60 then raise exception 'Incorrect or duplicate batch at %/%',s,lang; end if;
    end loop;
  end loop;
  active := public.begin_practice();
  -- Simulate a saved pre-fix attempt with one future-topic question.
  update learning_private.practice_attempts a set items=jsonb_set(a.items,'{0}',
    (select learning_private.public_item(b.question) || jsonb_build_object('id',b.id)
      from learning_private.practice_bank b where b.id='starter-1-en-b-4-17'))
    where a.id=(active#>>'{attempt,id}')::uuid;
  active := public.practice_overview();
  if active#>>'{attempt,items,0,id}'='starter-1-en-b-4-17' then raise exception 'Old unsafe session was not repaired'; end if;
  before_items := active#>'{attempt,items}';
  if jsonb_array_length(before_items)<>10 or active#>>'{pace,daily_steps}'<>'6' then raise exception '60-minute adaptive session incomplete'; end if;
  if before_items is distinct from public.begin_practice()#>'{attempt,items}' then raise exception 'Resume changed assignment'; end if;
  if exists(select 1 from jsonb_array_elements(before_items) x where x ? 'solution' or x ? 'explanation' or x ? 'revision') then
    raise exception 'Pre-answer feedback leaked'; end if;
  for item in select value from jsonb_array_elements(before_items) loop
    result := public.answer_practice((active#>>'{attempt,id}')::uuid,item->>'id',
      jsonb_build_object('value',(select solution->'value' from learning_private.practice_bank where id=item->>'id')));
    if result->>'correct'<>'true' then raise exception 'Shuffled option grading broke'; end if;
  end loop;
  active := public.finish_practice((active#>>'{attempt,id}')::uuid);
  if active->>'step'<>'2' then raise exception 'Proficiency progression broke'; end if;
  if exists(select 1 from learning_private.select_practice_items(learner,1,'en',10) c
    join jsonb_array_elements(before_items) used on lower(used->>'prompt')=lower(c.question->>'prompt')) then
    raise exception 'Repeated a seen question while unseen safe questions remain'; end if;
end;
$$;
-- A failed skill gets a bounded review share when other safe skills exist.
insert into learning_private.practice_attempts(user_id,study_day,step_number,attempt_number,items,answers,total,score,passed,finished_at,created_at)
select auth.uid(),current_date-1,1,1,jsonb_agg(question || jsonb_build_object('id',id)),
  jsonb_object_agg(id,jsonb_build_object('correct',false)),10,0,false,now(),now()+interval '1 second'
from (select * from learning_private.practice_candidates(1,'en') where skill='requests' limit 10) missed;
do $$
declare n integer;
begin
  select count(*) into n from learning_private.select_practice_items(auth.uid(),1,'en',20)
    where question->>'skill'='requests';
  if n<>4 then raise exception 'Weak skill review share is %, expected 4 of 20',n; end if;
end;
$$;
-- Check first open, reuse, invalidation after a bank edit, and completed editions.
do $$
declare
  edition jsonb := public.get_weekly_quiz('Asia/Kolkata');
  week_day date := (edition->>'day')::date;
  removed_id text := edition#>>'{questions,0,id}';
  reopened jsonb;
  picks jsonb;
begin
  if jsonb_array_length(edition->'questions') <> 30 or removed_id is null then
    raise exception 'Expected 30 weekly questions';
  end if;
  if public.get_weekly_quiz('Asia/Kolkata') is distinct from edition then
    raise exception 'Weekly reopen changed the saved assignment';
  end if;
  update learning_private.practice_bank set published=false
    where language=edition#>>'{questions,0,kind}'
      and lower(question->>'prompt')=lower(edition#>>'{questions,0,prompt}');
  reopened := public.get_weekly_quiz('Asia/Kolkata');
  if jsonb_array_length(reopened->'questions') <> 30 or exists (
    select 1 from jsonb_array_elements(reopened->'questions') q where q->>'id'=removed_id
  ) then raise exception 'Weekly quiz retained a withdrawn question'; end if;
  select jsonb_object_agg(q->>'id',0) into picks from jsonb_array_elements(reopened->'questions') q;
  perform public.submit_weekly_quiz(week_day,picks);
  edition := public.get_weekly_quiz('Asia/Kolkata');
  update learning_private.practice_bank set published=false where id=reopened#>>'{questions,0,id}';
  if public.get_weekly_quiz('Asia/Kolkata') is distinct from edition then
    raise exception 'A completed weekly edition was rebuilt';
  end if;
end;
$$;
-- Editor review updates the same AI draft instead of violating prompt uniqueness.
insert into learning_private.content_admins(user_id) values(auth.uid());
insert into learning_private.practice_bank(id,step_number,language,question,solution,source)
values('test-review-ai',1,'en',
  '{"type":"mcq","language":"en","prompt":"Choose the greeting for morning.","options":["Good morning.","Good night.","Goodbye.","See you later."],"explanation":"Good morning is used when meeting someone in the morning.","revision":"Use Good morning in the morning.","curriculum_day":1,"skill":"en-greetings","policy_version":2}',
  '{"type":"mcq","value":"Good morning."}','gemini');
select public.admin_save_practice_question(1,'en',question || '{"reviewed":true}'::jsonb,0,id)
from learning_private.practice_bank where id='test-review-ai';
do $$
begin
  if not exists(select 1 from learning_private.practice_candidates(1,'en') where id='test-review-ai') then
    raise exception 'Reviewed AI draft is not selectable'; end if;
end;
$$;
rollback;
