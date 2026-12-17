-- Run in a disposable database after all migrations and practice-seed.sql.
begin;
do $$
declare entry record;
begin
  if exists(select 1 from learning_private.practice_bank group by step_number,language
    having count(*)<60 or count(distinct question->>'type')<6) then
    raise exception 'A step lacks coverage or question variety'; end if;
  if (select count(*) from (select distinct step_number,language from learning_private.practice_bank) cells)<>300 then
    raise exception 'The 150 steps are incomplete'; end if;
  for entry in select distinct on (question->>'type') solution from learning_private.practice_bank
    where step_number=1 and language='en' order by question->>'type' loop
    if not learning_private.grade_item(entry.solution,jsonb_build_object('value',entry.solution->'value')) then
      raise exception 'A question format cannot be graded'; end if;
  end loop;
end;
$$;
insert into auth.users(id,email) values
 ('b1000000-0000-4000-8000-000000000001','practice-one@example.test'),
 ('b1000000-0000-4000-8000-000000000002','practice-two@example.test');
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
values ('b1000000-0000-4000-8000-000000000001','Practice One','both','both','Foundation','Foundation',90,10,true),
       ('b1000000-0000-4000-8000-000000000002','Practice Two','hi','both','Foundation','Foundation',90,10,false);

select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000001',true);
do $$
declare learner uuid := auth.uid(); item jsonb; active jsonb; attempt_id uuid; ordinal integer; result jsonb; weekly jsonb; picks jsonb;
begin
  active := public.practice_overview();
  if active->>'placed'<>'false' then raise exception 'Placement gate bypassed'; end if;
  active := public.begin_placement();
  if jsonb_array_length(active#>'{placement,items}')<>10 then raise exception 'Placement needs ten questions'; end if;
  if (select count(*) from jsonb_array_elements(active#>'{placement,items}') x where x->>'language'='en')<>5 then
    raise exception 'Both placement needs five English questions'; end if;
  if active#>'{placement,items,0,solution}' is not null then raise exception 'Placement answer leaked'; end if;
  if active#>'{placement,items,0,explanation}' is not null then raise exception 'Placement feedback leaked'; end if;
  for item in select value from jsonb_array_elements(active#>'{placement,items}') loop
    perform public.answer_placement(item->>'id',jsonb_build_object('value',
      (select solution->>'value' from learning_private.practice_bank where id=item->>'id')));
  end loop;
  active := public.practice_overview();
  if active->>'step'<>'11' or active#>>'{placement,score}'<>'10' then raise exception 'Placement did not start Foundation 1'; end if;
  active := public.begin_practice();
  attempt_id := (active#>>'{attempt,id}')::uuid;
  if jsonb_array_length(active#>'{attempt,items}')<>10 then raise exception 'Ten minutes needs ten questions'; end if;
  if (select count(*) from jsonb_array_elements(active#>'{attempt,items}') x where x->>'language'='en')<>5 then
    raise exception 'Both practice needs five English questions'; end if;
  if active#>'{attempt,items,0,solution}' is not null then raise exception 'Practice answer leaked'; end if;
  if active#>'{attempt,items,0,explanation}' is not null then raise exception 'Practice feedback leaked'; end if;
  if active#>'{attempt,items}' is distinct from public.practice_overview()#>'{attempt,items}' then
    raise exception 'Resumed option order changed'; end if;
  ordinal := 0;
  for item in select value from jsonb_array_elements(active#>'{attempt,items}') loop
    ordinal := ordinal + 1;
    result := public.answer_practice(attempt_id,item->>'id',jsonb_build_object('value',
      case when ordinal<=7 then (select solution->'value' from learning_private.practice_bank where id=item->>'id')
        else '"__wrong__"'::jsonb end));
    if (result->>'correct'='true') is distinct from (ordinal<=7) then raise exception 'Server grading mismatch'; end if;
  end loop;
  active := public.finish_practice(attempt_id);
  if active->>'step'<>'11' or active#>>'{attempt,passed}'<>'false' then raise exception 'Seven of ten passed'; end if;
  active := public.begin_practice();
  if active#>>'{attempt,id}'=attempt_id::text then raise exception 'Retry reused finished attempt'; end if;
  if active#>>'{attempt,step}'<>'11' then raise exception 'Retry changed step'; end if;
  attempt_id := (active#>>'{attempt,id}')::uuid;
  for item in select value from jsonb_array_elements(active#>'{attempt,items}') loop
    perform public.answer_practice(attempt_id,item->>'id',jsonb_build_object('value',
      (select solution->'value' from learning_private.practice_bank where id=item->>'id')));
  end loop;
  active := public.finish_practice(attempt_id);
  if active->>'step'<>'12' or active->>'last_advanced' is null then raise exception 'Passing retry did not advance'; end if;
  if jsonb_array_length(public.practice_history())<>2 then raise exception 'Attempt history is missing'; end if;
  if public.study_leaderboard('weekly')->>'my_rank'<>'1' then raise exception 'Practice activity did not rank'; end if;
  weekly := public.get_weekly_quiz('UTC');
  if jsonb_array_length(weekly->'questions')<>30 then raise exception 'Weekly test needs 30 practice questions'; end if;
  if weekly#>'{questions,0,answer}' is not null then raise exception 'Weekly answer leaked'; end if;
  select jsonb_object_agg(q.value->>'id',q.value->'answer') into picks
    from learning_private.weekly_quizzes w cross join lateral jsonb_array_elements(w.questions) q(value)
    where w.user_id=learner;
  result := public.submit_weekly_quiz((weekly->>'day')::date,picks);
  if result->>'score'<>'30' or result->>'total'<>'30' then raise exception 'Weekly practice review grading failed'; end if;
  active := public.begin_practice();
  if active->>'step'<>'12' or active#>>'{attempt,id}'<>attempt_id::text then raise exception 'Same-day step bypassed'; end if;
end;
$$;

select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000002',true);
do $$
declare item jsonb; active jsonb; ordinal integer := 0;
begin
  active := public.begin_placement();
  for item in select value from jsonb_array_elements(active#>'{placement,items}') loop
    ordinal := ordinal+1;
    perform public.answer_placement(item->>'id',jsonb_build_object('value',
      case when ordinal<=7 then (select solution->>'value' from learning_private.practice_bank where id=item->>'id')
        else '__wrong__' end));
  end loop;
  active := public.practice_overview();
  if active->>'step'<>'1' or active#>>'{placement,result_level}'<>'Beginner' then
    raise exception 'Below eight did not start lower tier'; end if;
  update public.learning_plans set minutes=60 where user_id=auth.uid();
  active := public.begin_practice();
  if jsonb_array_length(active#>'{attempt,items}')<>10 or active#>>'{pace,daily_steps}'<>'6' then raise exception 'Sixty minutes needs six ten-question steps'; end if;
  if exists(select 1 from jsonb_array_elements(active#>'{attempt,items}') x where x->>'language'<>'hi') then
    raise exception 'Hindi mode assigned another language'; end if;
end;
$$;
-- Resumed typed items receive Hindi choices without altering the saved attempt.
do $$
declare step_key integer; question_kind text; language_key text; hindi_row record; english_row record;
  attempt_id uuid; overview jsonb; assigned jsonb; options jsonb; answers jsonb;
begin
  foreach question_kind in array array['fill','meaning'] loop
    language_key := case when question_kind='fill' then 'hi' else 'en' end;
    select candidate_step into step_key from generate_series(1,150) candidate_step
      where exists(select 1 from learning_private.practice_candidates(candidate_step,language_key)
        where question->>'type'=question_kind and solution->>'value' ~ '[ऀ-ॿ]')
      and exists(select 1 from learning_private.practice_candidates(candidate_step,case when question_kind='fill' then 'en' else 'hi' end)
        where question->>'type'=question_kind and solution->>'value' !~ '[ऀ-ॿ]')
      and (select count(*) from learning_private.practice_candidates(candidate_step,language_key)
        where question->>'type'='mcq')>=8
      order by candidate_step limit 1;
    if step_key is null then raise notice 'No eligible bilingual % fixture; skipping projection check',question_kind; continue; end if;
    select * into strict hindi_row from learning_private.practice_candidates(step_key,language_key)
      where question->>'type'=question_kind and solution->>'value' ~ '[ऀ-ॿ]' limit 1;
    select * into strict english_row from learning_private.practice_candidates(step_key,case when question_kind='fill' then 'en' else 'hi' end)
      where question->>'type'=question_kind and solution->>'value' !~ '[ऀ-ॿ]' limit 1;

    update learning_private.practice_progress set current_step=step_key where user_id=auth.uid();
    assigned := jsonb_build_array(
      learning_private.public_item(hindi_row.question-'options') || jsonb_build_object('id',hindi_row.id),
      learning_private.public_item(english_row.question-'options') || jsonb_build_object('id',english_row.id));
    assigned := assigned || (select jsonb_agg(learning_private.public_item(question) || jsonb_build_object('id',id))
      from (select id,question from learning_private.practice_candidates(step_key,language_key)
        where question->>'type'='mcq' order by id limit 8) filler);
    insert into learning_private.practice_attempts(user_id,study_day,step_number,attempt_number,items,total)
      values(auth.uid(),current_date-7,step_key,step_key,assigned,10) returning id into attempt_id;
    perform public.answer_practice(attempt_id,english_row.id,jsonb_build_object('value',english_row.solution->'value'));
    select a.answers into answers from learning_private.practice_attempts a where a.id=attempt_id;

    overview := public.practice_overview();
    options := overview#>'{attempt,items,0,options}';
    if coalesce(jsonb_array_length(options),0)<3
      or (select count(*) from jsonb_array_elements_text(options) option
        where learning_private.grade_item(hindi_row.solution,jsonb_build_object('value',option)))<>1
      or (select count(distinct option) from jsonb_array_elements_text(options) option)<>jsonb_array_length(options) then
      raise exception 'Hindi % is missing distinct choices with exactly one correct answer',question_kind;
    end if;
    if overview#>>'{attempt,items,0,type}'<>question_kind
      or overview#>'{attempt,items,0,solution}' is not null
      or coalesce(jsonb_array_length(overview#>'{attempt,items,1,options}'),0)<>0
      or overview#>'{attempt,answers}' is distinct from answers
      or (select a.items from learning_private.practice_attempts a where a.id=attempt_id) is distinct from assigned
      or options is distinct from public.practice_overview()#>'{attempt,items,0,options}' then
      raise exception 'Choice projection changed stored work, grading data or English entry';
    end if;
    if public.answer_practice(attempt_id,hindi_row.id,jsonb_build_object('value',hindi_row.solution->'value'))->>'correct'<>'true' then
      raise exception 'Selecting the correct Hindi % answer failed to grade',question_kind;
    end if;
  end loop;
end;
$$;
rollback;
