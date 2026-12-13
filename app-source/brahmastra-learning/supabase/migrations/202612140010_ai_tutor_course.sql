begin;

-- A learner's writing is private. Only the tutor service may create or grade attempts.
create table public.lesson_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null,
  answer text not null check (char_length(answer) between 30 and 4000),
  status text not null default 'pending' check (status in ('pending','passed','retry','failed')),
  score smallint check (score between 0 and 100),
  feedback jsonb,
  created_at timestamptz not null default now(),
  graded_at timestamptz
);
create index lesson_attempts_user_lesson on public.lesson_attempts(user_id,lesson_id,created_at desc);
create index lesson_attempts_daily on public.lesson_attempts(user_id,created_at desc);
alter table public.lesson_attempts enable row level security;
revoke all on public.lesson_attempts from public,anon,authenticated;
grant select on public.lesson_attempts to authenticated;
create policy own_lesson_attempts on public.lesson_attempts for select to authenticated
  using ((select auth.uid())=user_id);

create function public.reserve_tutor_attempt(learner uuid, lesson_key text, response_text text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare attempt_id uuid;
begin
  if learner is null or char_length(response_text) not between 30 and 4000 then
    raise exception 'Write at least 30 and at most 4000 characters';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(learner::text,89115));
  if not exists(select 1 from public.lessons where id=lesson_key and published) then
    raise exception 'Lesson unavailable';
  end if;
  if (select count(*) from public.lesson_attempts
      where user_id=learner and created_at>=now()-interval '1 day' and status<>'failed')>=12 then
    raise exception 'Daily tutor limit reached. Continue tomorrow';
  end if;
  insert into public.lesson_attempts(user_id,lesson_id,answer)
    values(learner,lesson_key,response_text) returning id into attempt_id;
  return attempt_id;
end $$;
revoke execute on function public.reserve_tutor_attempt(uuid,text,text) from public,anon,authenticated;
grant execute on function public.reserve_tutor_attempt(uuid,text,text) to service_role;

-- Completing a signed-in lesson requires a passing writing attempt. Existing progress remains valid.
create or replace function public.complete_lesson(lesson_key text, default_timezone text)
returns void language plpgsql security definer set search_path = ''
as $$
declare learner uuid:=auth.uid(); zone text;
begin
  if learner is null then raise exception 'Sign in to continue'; end if;
  if not exists(select 1 from public.lessons where id=lesson_key and published) then raise exception 'Lesson unavailable'; end if;
  if not exists(select 1 from public.lesson_attempts where user_id=learner and lesson_id=lesson_key and status='passed')
    then raise exception 'Complete the writing practice and feedback first'; end if;
  select p.timezone into zone from public.profiles p where p.user_id=learner;
  zone:=coalesce(zone,default_timezone);
  if not learning_private.valid_timezone(zone) then raise exception 'Invalid timezone'; end if;
  insert into public.lesson_progress(user_id,lesson_id,completed_day)
    values(learner,lesson_key,(now() at time zone zone)::date) on conflict(user_id,lesson_id) do nothing;
end $$;

-- Four course gaps per scheduled run, spread between both languages and all levels.
create function public.plan_course_lessons()
returns jsonb language sql stable security definer set search_path = ''
as $$
  with target as (
    select track,level,ordinal from (values ('en'),('hi')) language(track)
    cross join unnest(array['Beginner','Foundation','Intermediate','Advanced','Master'])
      with ordinality bands(level,ordinal)
  ), coverage as (
    select t.track,t.level,t.ordinal,count(l.id)::int as available
    from target t left join public.lessons l on l.published and l.data->>'track'=t.track and l.data->>'level'=t.level
    group by t.track,t.level,t.ordinal
  )
  select coalesce(jsonb_agg(jsonb_build_object('track',track,'level',level,'available',available)
      order by available,ordinal,track),'[]'::jsonb)
  from (select * from coverage where available<10 order by available,ordinal,track limit 4) slots
$$;
revoke execute on function public.plan_course_lessons() from public,anon,authenticated;
grant execute on function public.plan_course_lessons() to service_role;

-- Automated lessons use the same validator as manual content and reject duplicate titles.
create function public.publish_course_lessons(candidates jsonb)
returns integer language plpgsql security definer set search_path = ''
as $$
declare item jsonb; body jsonb; entry_id text; written int:=0; track text; band text;
begin
  if jsonb_typeof(candidates) is distinct from 'array' or jsonb_array_length(candidates)>4 or pg_column_size(candidates)>190000
    then raise exception 'Invalid course batch'; end if;
  perform pg_catalog.pg_advisory_xact_lock(584913);
  for item in select value from jsonb_array_elements(candidates) loop
    begin
      body:=item; track:=body->>'track'; band:=body->>'level';
      perform learning_private.validate_content('lesson',body);
      if length(body->>'explanation')<220 or length(body->>'model')<90
        or jsonb_array_length(body->'examples')<2 or not body ? 'speaking' then continue; end if;
      if exists(select 1 from public.lessons l where l.published and l.data->>'track'=track
          and lower(l.data->>'title')=lower(body->>'title')) then continue; end if;
      if (select count(*) from public.lessons l where l.published and l.data->>'track'=track
          and l.data->>'level'=band)>=10 then continue; end if;
      entry_id:=gen_random_uuid()::text;
      body:=body||jsonb_build_object('id',entry_id);
      insert into learning_private.editorial_entries(id,type,stage,data,origin)
        values(entry_id,'lesson','published',body,'gemini');
      insert into learning_private.editorial_versions(id,revision,stage,data)
        values(entry_id,1,'published',body);
      perform learning_private.apply_publication(entry_id,'lesson',body,true);
      written:=written+1;
    exception when raise_exception or invalid_datetime_format or invalid_text_representation then
      continue;
    end;
  end loop;
  return written;
end $$;
revoke execute on function public.publish_course_lessons(jsonb) from public,anon,authenticated;
grant execute on function public.publish_course_lessons(jsonb) to service_role;

create function public.record_course_generation(run_id uuid, details jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if jsonb_typeof(details) is distinct from 'object' or pg_column_size(details)>12000 then
    raise exception 'Invalid course report'; end if;
  update learning_private.generation_runs
    set adaptive_result=coalesce(adaptive_result,'{}'::jsonb)||jsonb_build_object('course',details)
    where id=run_id and scope in ('scheduled','refill');
end $$;
revoke execute on function public.record_course_generation(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.record_course_generation(uuid,jsonb) to service_role;

commit;
