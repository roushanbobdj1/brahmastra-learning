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
    where c.source<>'fundamentals' or c.curriculum_day<>0) then
    raise exception 'Hindi entry includes premature matra or halant theory'; end if;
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
-- Keep English-target translations playable and replace only unanswered Hindi-target items.
do $$
declare hindi_item jsonb; answered_item jsonb; english_item jsonb; assigned jsonb; repaired jsonb; answers jsonb;
begin
  select learning_private.public_item(question) || jsonb_build_object('id',id)
  into strict hindi_item from learning_private.practice_bank
  where id='starter-30-en-f-lexicon-1-translation';
  select learning_private.public_item(question) || jsonb_build_object('id',id)
  into strict answered_item from learning_private.practice_bank
  where id='starter-30-en-f-lexicon-2-translation';
  select learning_private.public_item(question) || jsonb_build_object('id',id)
  into strict english_item from learning_private.practice_candidates(30,'hi')
  where question->>'type'='translation' limit 1;

  if exists(select 1 from learning_private.practice_candidates(30,'en')
    where question->>'type'='translation' and solution->>'value' ~ '[ऀ-ॿ]') then
    raise exception 'Hindi-target translation was assigned';
  end if;
  assigned := jsonb_build_array(hindi_item,english_item,answered_item);
  answers := jsonb_build_object(answered_item->>'id',jsonb_build_object('correct',true));
  repaired := learning_private.refresh_practice_items('00000000-0000-4000-8000-000000000000',30,assigned,answers);
  if jsonb_array_length(repaired)<>3 or repaired->1 is distinct from english_item
    or repaired->2 is distinct from answered_item or repaired->0->>'language'<>'en'
    or repaired->0->>'id'=hindi_item->>'id' then
    raise exception 'Translation repair changed the wrong question or lost progress';
  end if;
  if repaired is distinct from learning_private.refresh_practice_items(
    '00000000-0000-4000-8000-000000000000',30,repaired,answers) then
    raise exception 'Translation repair is not stable on resume';
  end if;
end;
$$;
-- A model's self-declared beginner label cannot bypass the review requirement.
insert into learning_private.practice_bank(id,step_number,language,question,solution,source)
values ('test-hard-ai',1,'en','{"type":"mcq","prompt":"Explain the counterfactual implication.","options":["A","B"],"explanation":"x","revision":"x","policy_version":2,"curriculum_day":1,"skill":"advanced-logic"}',
  '{"type":"mcq","value":"A"}','gemini');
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
  if jsonb_array_length(before_items)<>60 then raise exception '60-minute beginner session incomplete'; end if;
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
from (select * from learning_private.practice_candidates(1,'en') where skill='en-letter-case' limit 10) missed;
do $$
declare n integer;
begin
  select count(*) into n from learning_private.select_practice_items(auth.uid(),1,'en',20)
    where question->>'skill'='en-letter-case';
  if n<>4 then raise exception 'Weak skill review share is %, expected 4 of 20',n; end if;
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
