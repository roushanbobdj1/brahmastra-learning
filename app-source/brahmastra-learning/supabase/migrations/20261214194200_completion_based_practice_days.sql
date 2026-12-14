begin;

-- An unfinished study day survives midnight and absence. Calendar dates never
-- unlock curriculum steps: only a fully answered, server-graded pass does.
create index if not exists practice_attempts_open_step
  on learning_private.practice_attempts(user_id,step_number,created_at desc) where finished_at is null;

create or replace function public.practice_overview()
returns jsonb language plpgsql security definer set search_path = '' as $$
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
  if latest.id is not null and latest.finished_at is null then
    refreshed := learning_private.refresh_practice_items(learner,latest.step_number,latest.items,latest.answers);
    if refreshed is distinct from latest.items then
      update learning_private.practice_attempts set items=refreshed where id=latest.id returning * into latest;
    end if;
  end if;
  start_step := learning_private.step_for_level(coalesce(placement.result_level,'Beginner'));
  return jsonb_build_object('placed',state.placed,'step',state.current_step,
    'level',learning_private.level_for_step(state.current_step),'today',today,
    'last_advanced',state.last_advanced,
    'learning_day',least(151-start_step,greatest(1,state.current_step-start_step+1)),
    'completed_days',greatest(0,state.current_step-start_step),
    'placement',case when placement.user_id is null then null else jsonb_build_object(
      'items',(select coalesce(jsonb_agg(learning_private.public_item(item) order by ord),'[]'::jsonb)
        from jsonb_array_elements(placement.items) with ordinality x(item,ord)),
      'answers',placement.answers,'score',placement.score,'result_level',placement.result_level) end,
    'attempt',case when latest.id is null then null else jsonb_build_object(
      'id',latest.id,'step',latest.step_number,'started_on',latest.study_day,'items',latest.items,'answers',latest.answers,
      'score',latest.score,'passed',latest.passed,'finished',latest.finished_at is not null) end);
end;
$$;


create or replace function public.begin_practice()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  today date; latest learning_private.practice_attempts; selected jsonb; count_en integer; count_hi integer;
  next_number integer;
begin
  perform learning_private.require_learner(learner);
  perform pg_advisory_xact_lock(hashtextextended('practice:' || learner::text,0));
  select * into plan from public.learning_plans where user_id=learner;
  perform public.practice_overview();
  select * into state from learning_private.practice_progress where user_id=learner for update;
  if not state.placed then raise exception 'Finish placement first'; end if;
  if state.current_step>150 then return public.practice_overview(); end if;
  today := (now() at time zone state.study_timezone)::date;
  if state.last_advanced>=today then return public.practice_overview(); end if;
  select * into latest from learning_private.practice_attempts where user_id=learner and step_number=state.current_step
    and (finished_at is null or (finished_at at time zone state.study_timezone)::date=today)
    order by (finished_at is null) desc,coalesce(finished_at,created_at) desc,study_day desc,attempt_number desc,id desc limit 1 for update;
  if latest.id is not null and latest.finished_at is null then return public.practice_overview(); end if;
  if latest.passed then return public.practice_overview(); end if;
  if latest.id is not null then
    count_en := (select count(*) from jsonb_array_elements(latest.items) x where x->>'language'='en');
    count_hi := latest.total-count_en;
  else
    count_en := case when plan.language='both' then plan.minutes/2 when plan.language='en' then plan.minutes else 0 end;
    count_hi := plan.minutes-count_en;
  end if;
  select coalesce(max(attempt_number),0)+1 into next_number
    from learning_private.practice_attempts where user_id=learner and study_day=today;
  with picked as (
    select * from learning_private.select_practice_items(learner,state.current_step,'en',count_en)
    union all
    select * from learning_private.select_practice_items(learner,state.current_step,'hi',count_hi)
  ), shuffled as (
    select learning_private.public_item(question) || jsonb_build_object('id',id,'options',
      case when question ? 'options' then (select jsonb_agg(value order by random()) from jsonb_array_elements(question->'options') value)
        else '[]'::jsonb end,
      'left',case when question ? 'left' then (select jsonb_agg(value order by random()) from jsonb_array_elements(question->'left') value)
        else '[]'::jsonb end,
      'right',case when question ? 'right' then (select jsonb_agg(value order by random()) from jsonb_array_elements(question->'right') value)
        else '[]'::jsonb end,
      'tiles',case when question ? 'tiles' then (select jsonb_agg(value order by random()) from jsonb_array_elements(question->'tiles') value)
        else '[]'::jsonb end) item from picked
  ) select jsonb_agg(item order by (item->>'curriculum_day')::integer,random()) into selected from shuffled;
  if jsonb_array_length(coalesce(selected,'[]'::jsonb))<>count_en+count_hi then
    raise exception 'Level-safe practice bank is incomplete for this step'; end if;
  insert into learning_private.practice_attempts(user_id,study_day,step_number,attempt_number,items,total)
    values(learner,today,state.current_step,next_number,selected,count_en+count_hi);
  return public.practice_overview();
end;
$$;

create or replace function public.finish_practice(attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid := auth.uid(); attempt learning_private.practice_attempts; state learning_private.practice_progress;
  correct_count integer; did_pass boolean; completed_on date;
begin
  perform learning_private.require_learner(learner);
  perform pg_advisory_xact_lock(hashtextextended('practice:' || learner::text,0));
  select * into attempt from learning_private.practice_attempts where id=attempt_id and user_id=learner for update;
  if attempt.id is null then raise exception 'Attempt not found'; end if;
  if attempt.finished_at is not null then return public.practice_overview(); end if;
  select * into state from learning_private.practice_progress where user_id=learner for update;
  completed_on := (now() at time zone state.study_timezone)::date;
  if state.current_step<>attempt.step_number then raise exception 'This is no longer your current step'; end if;
  if state.last_advanced>=completed_on then raise exception 'The next step opens on your next study day'; end if;
  if (select count(*) from jsonb_object_keys(attempt.answers))<>attempt.total then raise exception 'Answer every question first'; end if;
  select count(*) into correct_count from jsonb_each(attempt.answers) x where x.value->>'correct'='true';
  did_pass := correct_count >= ceil(attempt.total*0.8);
  update learning_private.practice_attempts set score=correct_count,passed=did_pass,finished_at=now() where id=attempt_id;
  if did_pass then
    if state.current_step=attempt.step_number and (state.last_advanced is null or state.last_advanced<completed_on) then
      update learning_private.practice_progress set current_step=current_step+1,last_advanced=completed_on,updated_at=now() where user_id=learner;
    end if;
  end if;
  return public.practice_overview();
end;
$$;

create or replace function public.practice_history()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare learner uuid := auth.uid(); study_zone text;
begin
  perform learning_private.require_learner(learner);
  select study_timezone into study_zone from learning_private.practice_progress where user_id=learner;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',id,
    'day',coalesce((finished_at at time zone study_zone)::date,study_day),
    'started_on',study_day,'step',step_number,'score',score,'total',total,'passed',passed,'attempt',attempt_number)
    order by coalesce(finished_at,created_at) desc,study_day desc,attempt_number desc,id desc),'[]'::jsonb)
    from (select * from learning_private.practice_attempts where user_id=learner
      order by coalesce(finished_at,created_at) desc,study_day desc,attempt_number desc,id desc limit 100) recent);
end;
$$;

create or replace function public.study_leaderboard(category text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare learner uuid := auth.uid(); today date := learning_private.common_today(); monday date;
begin
  perform learning_private.require_learner(learner);
  if category not in ('weekly','overall','streak') then raise exception 'Invalid category'; end if;
  monday := date_trunc('week',today)::date;
  return (
    with participants as (
      select p.user_id,p.display_name,s.study_timezone,(now() at time zone s.study_timezone)::date local_day
      from public.learning_plans p join learning_private.practice_progress s using(user_id)
      where p.leaderboard and not exists(select 1 from learning_private.content_admins a where a.user_id=p.user_id)
    ), answers as (
      select a.user_id,sum(answer_count)*60 overall,
        sum(answer_count) filter(where coalesce((a.finished_at at time zone p.study_timezone)::date,a.study_day)>=monday)*60 weekly
      from learning_private.practice_attempts a
      cross join lateral (select count(*) answer_count from jsonb_object_keys(a.answers)) answered
      join participants p on p.user_id=a.user_id group by a.user_id
    ), passed_days as (
      select distinct a.user_id,(a.finished_at at time zone p.study_timezone)::date as study_day from learning_private.practice_attempts a
      join participants p on p.user_id=a.user_id where a.passed
    ), streak_rows as (
      select d.user_id,d.study_day,d.study_day+row_number() over(partition by d.user_id order by d.study_day desc)::int grp
      from passed_days d
    ), streaks as (
      select distinct on (s.user_id) s.user_id,count(*) streak,max(s.study_day) last_day
      from streak_rows s group by s.user_id,s.grp order by s.user_id,last_day desc
    ), counts as (
      select p.user_id,p.display_name,coalesce(a.overall,0) overall,coalesce(a.weekly,0) weekly,
        case when k.last_day>=p.local_day-1 then k.streak else 0 end streak
      from participants p left join answers a using(user_id) left join streaks k using(user_id)
    ), ranks as (
      select *,rank() over(order by case category when 'weekly' then weekly when 'overall' then overall else streak end desc) position
      from counts where case category when 'weekly' then weekly when 'overall' then overall else streak end>0
    )
    select jsonb_build_object('entries',coalesce((select jsonb_agg(jsonb_build_object(
      'name',display_name,'position',position,'weekly',weekly,'overall',overall,'streak',streak,'mine',user_id=learner)
      order by position,display_name) from (select * from ranks order by position,display_name,user_id limit 100) leaders),'[]'::jsonb),
      'my_rank',(select position from ranks where user_id=learner))
  );
end;
$$;

-- Correct the advancement date of old cross-midnight completions without
-- changing any level, answer, attempt or earned score.
update learning_private.practice_progress p set last_advanced=passed.completed_on,updated_at=now()
from (
  select a.user_id,max((a.finished_at at time zone state.study_timezone)::date) completed_on
  from learning_private.practice_attempts a join learning_private.practice_progress state using(user_id)
  where a.passed and a.step_number=state.current_step-1 group by a.user_id
) passed where p.user_id=passed.user_id and (p.last_advanced is null or p.last_advanced<passed.completed_on);

commit;
