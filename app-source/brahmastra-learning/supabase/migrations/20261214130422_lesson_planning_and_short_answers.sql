begin;

-- Existing assignments retain their estimates. These eight lessons can be read
-- and assessed in a ten-minute core session, with listening and speaking as practice.
with shorter(id, original_minutes) as (values
  ('en-counter',12), ('en-negotiate',12), ('en-audience',12),
  ('hi-prativad',12), ('hi-samjhauta',12), ('hi-shrota',12),
  ('en-professional-letter',15), ('hi-formal-application',15)
)
update public.lessons l
set data = jsonb_set(l.data, '{core_minutes}', '10'::jsonb)
from shorter
where l.id = shorter.id and (l.data->>'minutes')::integer = shorter.original_minutes
  and not (l.data ? 'core_minutes');

create function learning_private.lesson_plan_minutes(body jsonb)
returns integer language sql immutable set search_path = ''
as $$
  select case when body->>'core_minutes' ~ '^([1-9]|[1-5][0-9]|60)$'
    then least((body->>'core_minutes')::integer, (body->>'minutes')::integer)
    else (body->>'minutes')::integer end;
$$;

create or replace function learning_private.assign_study_day(learner uuid)
returns void language plpgsql set search_path = ''
as $$
declare
  plan public.learning_plans;
  today date := learning_private.learner_day(learner);
  day_number integer;
  done_days integer;
  tracks text[];
  selected text[];
  estimates integer[];
  chosen record;
  spent integer;
  start_rank integer;
  end_rank integer;
  preferred_rank integer;
  level_names text[] := array['Beginner','Foundation','Intermediate','Advanced','Master'];
begin
  perform learning_private.require_learner(learner);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(learner::text,89116));
  if exists(select 1 from learning_private.study_days where user_id=learner
    and (completed_on is null or completed_on>=today)) then return; end if;

  select * into plan from public.learning_plans where user_id=learner;
  select count(*), coalesce(max(number),0)+1 into done_days, day_number
    from learning_private.study_days where user_id=learner;
  if done_days>=plan.target_days then return; end if;

  tracks := case when plan.language='both' then array['en','hi'] else array[plan.language] end;
  start_rank := array_position(level_names,plan.start_level);
  end_rank := greatest(start_rank,array_position(level_names,plan.target_level));
  preferred_rank := start_rank + least(end_rank-start_rank, (done_days*(end_rank-start_rank+1))/plan.target_days);
  if exists(select 1 from public.lesson_attempts where user_id=learner and status='retry'
      and created_at>=now()-interval '2 days') then
    preferred_rank := greatest(start_rank, preferred_rank-1);
  end if;

  -- If only one language fits today, prefer the language assigned least recently.
  select array_agg(languages.track order by history.last_day nulls first, languages.ordinality)
    into tracks
    from unnest(tracks) with ordinality languages(track, ordinality)
    left join lateral (
      select max(t.day_number) as last_day
      from learning_private.study_tasks t join public.lessons l on l.id=t.lesson_id
      where t.user_id=learner and l.data->>'track'=languages.track
    ) history on true;

  with available as (
    select l.id, l.data->>'track' as track, learning_private.lesson_plan_minutes(l.data) as minutes,
      row_number() over (partition by l.data->>'track' order by
        abs(array_position(level_names,l.data->>'level')-preferred_rank),
        learning_private.skill_rank(learner,l.data->>'skill'),l.position,l.id) as priority
    from public.lessons l
    where l.published and l.data->>'track'=any(tracks)
      and array_position(level_names,l.data->>'level') between start_rank and end_rank
      and learning_private.lesson_plan_minutes(l.data) between 1 and plan.minutes
      and not exists(select 1 from public.lesson_progress p where p.user_id=learner and p.lesson_id=l.id)
  ), options as (
    select array[a.id,b.id] as lesson_ids, array[a.minutes,b.minutes] as lesson_minutes,
      a.minutes+b.minutes as total, 2 as language_count, 1 as track_order, a.priority, b.priority as second_priority
    from available a join available b on a.track=tracks[1] and b.track=tracks[2]
    where a.minutes+b.minutes<=plan.minutes
    union all
    select array[a.id], array[a.minutes], a.minutes, 1, array_position(tracks,a.track), a.priority, 0
    from available a
  )
  select lesson_ids, lesson_minutes, total into selected, estimates, spent
    from options order by language_count desc, track_order, priority, second_priority limit 1;
  if not found then return; end if;

  for chosen in
    select l.id, learning_private.lesson_plan_minutes(l.data) as minutes
    from public.lessons l
    where l.published and l.data->>'track'=any(tracks) and not (l.id=any(selected))
      and array_position(level_names,l.data->>'level') between start_rank and preferred_rank
      and not exists(select 1 from public.lesson_progress p where p.user_id=learner and p.lesson_id=l.id)
    order by abs(array_position(level_names,l.data->>'level')-preferred_rank),
      learning_private.skill_rank(learner,l.data->>'skill'),l.position,l.id
  loop
    if chosen.minutes between 1 and plan.minutes-spent then
      selected := array_append(selected, chosen.id);
      estimates := array_append(estimates, chosen.minutes);
      spent := spent+chosen.minutes;
    end if;
    exit when spent=plan.minutes;
  end loop;

  insert into learning_private.study_days(user_id,number,target_minutes,assigned_on)
    values(learner,day_number,plan.minutes,today);
  insert into learning_private.study_tasks(user_id,day_number,position,lesson_id,minutes)
    select learner,day_number,x.position,x.id,x.minutes
    from unnest(selected,estimates) with ordinality x(id,minutes,position);
end;
$$;

alter table public.lesson_attempts drop constraint lesson_attempts_answer_check;
alter table public.lesson_attempts add constraint lesson_attempts_answer_check
  check (answer ~ '[^[:space:]]' and char_length(answer)<=4000) not valid;

create or replace function public.reserve_tutor_attempt(learner uuid, lesson_key text, response_text text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare attempt_id uuid;
begin
  perform learning_private.require_learner(learner);
  if response_text is null or response_text !~ '[^[:space:]]' or char_length(response_text)>4000 then
    raise exception 'Write an answer of up to 4000 characters';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(learner::text,89115));
  if not exists(select 1 from public.lessons where id=lesson_key and published)
    or not coalesce(learning_private.allowed_lesson(learner,lesson_key),false) then
    raise exception 'Complete the previous lesson first';
  end if;
  if (select count(*) from public.lesson_attempts
      where user_id=learner and created_at>=now()-interval '1 day')>=25 then
    raise exception 'Daily tutor limit reached. Continue tomorrow';
  end if;
  insert into public.lesson_attempts(user_id,lesson_id,answer)
    values(learner,lesson_key,response_text) returning id into attempt_id;
  return attempt_id;
end;
$$;

commit;
