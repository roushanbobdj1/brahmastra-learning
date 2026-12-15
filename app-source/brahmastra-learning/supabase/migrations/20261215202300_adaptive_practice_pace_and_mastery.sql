-- Adaptive pace: each earned step has 10 questions. The daily allowance is server-locked.
-- Existing attempts, including longer saved sessions, and all prior progress are retained.
alter table learning_private.practice_progress add column pace_day date,
 add column pace_minutes integer check(pace_minutes in (10,15,20,30,45,60)),
 add column pace_limit integer check(pace_limit between 1 and 6),
 add column pace_carry integer not null default 0 check(pace_carry in (0,5));
alter table learning_private.practice_attempts add column mastery boolean not null default false;

-- Fractional plans alternate 1/2 or 4/5, carrying at most five minutes after a successful study day.
create function learning_private.practice_pace(learner uuid,plan_minutes integer,state learning_private.practice_progress,today date)
returns jsonb language plpgsql stable set search_path='' as $$
declare allocation integer; remainder integer; minutes_used integer; passed_today integer; remaining integer;
begin
 if state.pace_day=today then
   allocation:=state.pace_limit; remainder:=state.pace_carry; minutes_used:=state.pace_minutes;
 else
   minutes_used:=plan_minutes;
   remainder:=case when state.pace_day<today and state.last_advanced=state.pace_day and state.pace_minutes=plan_minutes then state.pace_carry else 0 end;
   allocation:=(minutes_used+remainder)/10;remainder:=(minutes_used+remainder)%10;
 end if;
 select count(distinct a.step_number) into passed_today from learning_private.practice_attempts a
 where a.user_id=learner and a.passed is true and a.finished_at is not null and a.step_number<state.current_step
 and a.finished_at >= (today::timestamp at time zone state.study_timezone)
 and a.finished_at < ((today+1)::timestamp at time zone state.study_timezone);
 -- Preserve the same-day guard for pre-migration progress and legacy records.
 if state.last_advanced=today then passed_today:=greatest(1,passed_today);end if;
 remaining:=greatest(0,least(allocation-passed_today,151-state.current_step));
 return jsonb_build_object('minutes',minutes_used,'daily_steps',allocation,'passed_today',passed_today,'remaining_steps',remaining,'carry_minutes',remainder,
 'next_mastery',state.current_step in (10,30,60,100,150),'locked',coalesce(state.pace_day=today,false),
 'estimated_days',ceil(greatest(0,151-state.current_step)*10.0/plan_minutes)::integer);
end $$;
revoke all on function learning_private.practice_pace(uuid,integer,learning_private.practice_progress,date) from public,anon,authenticated;

-- Five points across the entire tier, rather than a quiz based only on its final lesson.
create function learning_private.mastery_practice_pick(step_key integer,lang_key text,needed integer,previous jsonb)
returns table(id text,question jsonb,solution jsonb,curriculum_day integer)
language plpgsql set search_path='' as $$
declare first_step integer:=learning_private.step_for_level(learning_private.level_for_step(step_key));
 checkpoint integer; n integer; picked record; used_ids text[]:=array[]::text[]; used_prompts text[]:=array[]::text[];
begin
 if needed<=0 then return;end if;
 if step_key not in (10,30,60,100,150) or needed not in (5,10) then raise exception 'Invalid mastery assignment';end if;
 for n in 0..4 loop
   checkpoint:=first_step+(step_key-first_step)*n/4;
   for picked in
    select c.id,c.question,c.solution,c.curriculum_day from learning_private.practice_candidates(checkpoint,lang_key) c
    where not(c.id=any(used_ids)) and not(lower(c.question->>'prompt')=any(used_prompts))
    and (c.question->>'type'<>'mcq' or (jsonb_typeof(c.question->'options')='array' and jsonb_array_length(c.question->'options')=4
      and (select count(distinct v) from jsonb_array_elements_text(c.question->'options') v)=4 and c.question->'options' ? (c.solution->>'value')))
    order by exists(select 1 from jsonb_array_elements(coalesce(previous,'[]')) x where x->>'id'=c.id or lower(x->>'prompt')=lower(c.question->>'prompt')),
      abs(c.curriculum_day-learning_private.practice_day_limit(checkpoint)),random()
    limit needed/5
   loop
     used_ids:=array_append(used_ids,picked.id);used_prompts:=array_append(used_prompts,lower(picked.question->>'prompt'));
     id:=picked.id;question:=picked.question;solution:=picked.solution;curriculum_day:=picked.curriculum_day;return next;
   end loop;
 end loop;
 if cardinality(used_ids)<>needed then raise exception 'Mastery bank is incomplete for this level';end if;
end $$;
revoke all on function learning_private.mastery_practice_pick(integer,text,integer,jsonb) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.practice_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  today date; latest learning_private.practice_attempts; placement learning_private.placement_attempts; refreshed jsonb; start_step integer;
begin
  perform learning_private.require_learner(learner);
  select * into plan from public.learning_plans where user_id=learner;
  insert into learning_private.practice_progress(user_id,placed,current_step,study_timezone)
    values (learner,plan.start_level='Beginner',learning_private.step_for_level(plan.start_level),
      coalesce((select timezone from public.profiles where user_id=learner),'Asia/Kolkata'))
    on conflict (user_id) do nothing;
  select * into state from learning_private.practice_progress where user_id=learner;
  today := (now() at time zone state.study_timezone)::date;
  select * into placement from learning_private.placement_attempts where user_id=learner;
  select * into latest from learning_private.practice_attempts where user_id=learner and
      ((finished_at is null and step_number=state.current_step)
        or (finished_at at time zone state.study_timezone)::date=today)
    order by (finished_at is null) desc,coalesce(finished_at,created_at) desc,study_day desc,attempt_number desc,id desc limit 1 for update;
  if latest.id is not null and latest.finished_at is null and not latest.mastery then
    refreshed := learning_private.refresh_practice_items(learner,latest.step_number,latest.items,latest.answers);
    if refreshed is distinct from latest.items then
      update learning_private.practice_attempts set items=refreshed where id=latest.id returning * into latest;
    end if;
  end if;
  start_step := learning_private.step_for_level(coalesce(placement.result_level,'Beginner'));
  return jsonb_build_object('placed',state.placed,'step',state.current_step,
    'level',learning_private.level_for_step(state.current_step),'today',today,
    'last_advanced',state.last_advanced,
    'pace',learning_private.practice_pace(learner,plan.minutes,state,today),
    'learning_day',least(151-start_step,greatest(1,state.current_step-start_step+1)),
    'completed_days',greatest(0,state.current_step-start_step),
    'placement',case when placement.user_id is null then null else jsonb_build_object(
      'items',learning_private.public_practice_items(placement.items,placement.user_id::text),
      'answers',placement.answers,'score',placement.score,'result_level',placement.result_level) end,
    'attempt',case when latest.id is null then null else jsonb_build_object(
      'id',latest.id,'step',latest.step_number,'started_on',latest.study_day,'mastery',latest.mastery,
      'items',learning_private.public_practice_items(latest.items,latest.id::text),'answers',latest.answers,
      'score',latest.score,'passed',latest.passed,'finished',latest.finished_at is not null) end);
end;
$function$;

CREATE OR REPLACE FUNCTION public.begin_practice()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  today date; latest learning_private.practice_attempts; selected jsonb; count_en integer; count_hi integer;
  next_number integer; pace jsonb; is_mastery boolean;
begin
  perform learning_private.require_learner(learner);
  perform pg_advisory_xact_lock(hashtextextended('practice:' || learner::text,0));
  select * into plan from public.learning_plans where user_id=learner;
  perform public.practice_overview();
  select * into state from learning_private.practice_progress where user_id=learner for update;
  if not state.placed then raise exception 'Finish placement first'; end if;
  if state.current_step>150 then return public.practice_overview(); end if;
  today := (now() at time zone state.study_timezone)::date;
  pace:=learning_private.practice_pace(learner,plan.minutes,state,today);
  if (pace->>'remaining_steps')::integer<=0 then return public.practice_overview(); end if;
  select * into latest from learning_private.practice_attempts where user_id=learner and step_number=state.current_step
    and (finished_at is null or (finished_at at time zone state.study_timezone)::date=today)
    order by (finished_at is null) desc,coalesce(finished_at,created_at) desc,study_day desc,attempt_number desc,id desc limit 1 for update;
  if latest.id is not null and latest.finished_at is null then return public.practice_overview(); end if;
  if latest.passed then return public.practice_overview(); end if;
  if state.pace_day is distinct from today then
    update learning_private.practice_progress set pace_day=today,pace_minutes=(pace->>'minutes')::integer,
      pace_limit=(pace->>'daily_steps')::integer,pace_carry=(pace->>'carry_minutes')::integer where user_id=learner;
  end if;
  is_mastery:=state.current_step in (10,30,60,100,150);
  count_en := case when plan.language='both' then 5 when plan.language='en' then 10 else 0 end;
  count_hi := 10-count_en;
  select coalesce(max(attempt_number),0)+1 into next_number
    from learning_private.practice_attempts where user_id=learner and study_day=today;
  with picked as (
    select * from learning_private.daily_practice_pick(learner,state.current_step,'en',case when is_mastery then 0 else count_en end,coalesce(latest.items,'[]'))
    union all
    select * from learning_private.daily_practice_pick(learner,state.current_step,'hi',case when is_mastery then 0 else count_hi end,coalesce(latest.items,'[]'))
    union all
    select * from learning_private.mastery_practice_pick(state.current_step,'en',case when is_mastery then count_en else 0 end,coalesce(latest.items,'[]'))
    union all
    select * from learning_private.mastery_practice_pick(state.current_step,'hi',case when is_mastery then count_hi else 0 end,coalesce(latest.items,'[]'))
  ), shuffled as (
    select p.question->>'language' lang,
      learning_private.daily_shuffle(p.question,p.solution,prev.item)||jsonb_build_object('id',p.id) item,
      row_number() over(partition by p.question->>'language' order by random()) rn
    from picked p left join lateral (
      select x.value item from jsonb_array_elements(coalesce(latest.items,'[]')) x(value)
       where x.value->>'id'=p.id or lower(x.value->>'prompt')=lower(p.question->>'prompt') limit 1
    ) prev on true
  ) select jsonb_agg(item order by rn,case when count_hi>count_en or (count_hi=count_en and next_number%2=0)
    then case lang when 'hi' then 0 else 1 end else case lang when 'en' then 0 else 1 end end)
    into selected from shuffled;
  if jsonb_array_length(coalesce(selected,'[]'::jsonb))<>count_en+count_hi then
    raise exception 'Level-safe practice bank is incomplete for this step'; end if;
  insert into learning_private.practice_attempts(user_id,study_day,step_number,attempt_number,items,total,mastery)
    values(learner,today,state.current_step,next_number,selected,count_en+count_hi,is_mastery);
  return public.practice_overview();
end;
$function$;

CREATE OR REPLACE FUNCTION public.finish_practice(attempt_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare learner uuid := auth.uid(); attempt learning_private.practice_attempts; state learning_private.practice_progress;
  correct_count integer; did_pass boolean; completed_on date; pace jsonb; minutes_selected integer;
begin
  perform learning_private.require_learner(learner);
  perform pg_advisory_xact_lock(hashtextextended('practice:' || learner::text,0));
  select * into attempt from learning_private.practice_attempts where id=attempt_id and user_id=learner for update;
  if attempt.id is null then raise exception 'Attempt not found'; end if;
  if attempt.finished_at is not null then return public.practice_overview(); end if;
  select * into state from learning_private.practice_progress where user_id=learner for update;
  completed_on := (now() at time zone state.study_timezone)::date;
  if state.current_step<>attempt.step_number then raise exception 'This is no longer your current step'; end if;
  select minutes into minutes_selected from public.learning_plans where user_id=learner;
  pace:=learning_private.practice_pace(learner,minutes_selected,state,completed_on);
  if (pace->>'remaining_steps')::integer<=0 then raise exception 'The next step opens on your next study day'; end if;
  if (select count(*) from jsonb_object_keys(attempt.answers))<>attempt.total then raise exception 'Answer every question first'; end if;
  select count(*) into correct_count from jsonb_each(attempt.answers) x where x.value->>'correct'='true';
  did_pass := correct_count >= ceil(attempt.total*0.8);
  if attempt.mastery then
    -- Require 80% in EACH assigned language, not merely an aggregate pass.
    did_pass:=did_pass and not exists(
      select 1 from jsonb_array_elements(attempt.items) i group by i->>'language'
      having count(*) filter(where attempt.answers->(i->>'id')->>'correct'='true') < ceil(count(*)*0.8)
    );
  end if;
  if state.pace_day is distinct from completed_on then
    update learning_private.practice_progress set pace_day=completed_on,pace_minutes=(pace->>'minutes')::integer,
      pace_limit=(pace->>'daily_steps')::integer,pace_carry=(pace->>'carry_minutes')::integer where user_id=learner;
  end if;
  update learning_private.practice_attempts set score=correct_count,passed=did_pass,finished_at=now() where id=attempt_id;
  if did_pass then
    if state.current_step=attempt.step_number then
      update learning_private.practice_progress set current_step=current_step+1,last_advanced=completed_on,updated_at=now() where user_id=learner;
    end if;
  end if;
  return public.practice_overview();
end;
$function$;

CREATE OR REPLACE FUNCTION public.practice_history()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare learner uuid := auth.uid(); study_zone text;
begin
  perform learning_private.require_learner(learner);
  select study_timezone into study_zone from learning_private.practice_progress where user_id=learner;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',id,
    'day',coalesce((finished_at at time zone study_zone)::date,study_day),
    'started_on',study_day,'step',step_number,'mastery',mastery,'score',score,'total',total,'passed',passed,'attempt',attempt_number)
    order by coalesce(finished_at,created_at) desc,study_day desc,attempt_number desc,id desc),'[]'::jsonb)
    from (select * from learning_private.practice_attempts where user_id=learner
      order by coalesce(finished_at,created_at) desc,study_day desc,attempt_number desc,id desc limit 100) recent);
end;
$function$;
