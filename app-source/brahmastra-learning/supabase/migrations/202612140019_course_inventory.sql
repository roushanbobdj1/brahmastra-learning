begin;
-- Course generation keeps a working reserve for enrolled learners at each selected level.
create or replace function public.plan_course_lessons()
returns jsonb language sql stable security definer set search_path=''
as $$
  with bands as (
    select track,level,ordinal from unnest(array['en','hi']) tracks(track)
      cross join unnest(array['Beginner','Foundation','Intermediate','Advanced','Master']) with ordinality levels(level,ordinal)
  ), counts as (
    select b.*,
      (select count(*) from public.lessons l where l.published and l.data->>'track'=b.track and l.data->>'level'=b.level) available,
      (select count(*) from public.learning_plans p where p.language in (b.track,'both')
        and b.ordinal between array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'],p.start_level)
          and array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'],p.target_level)
        and (select count(*) from learning_private.study_days d where d.user_id=p.user_id and d.completed_on is not null)<p.target_days) demand,
      (select count(*) from public.lesson_progress p join public.lessons l on l.id=p.lesson_id
        where l.data->>'track'=b.track and l.data->>'level'=b.level) studied
    from bands b
  ), targets as (
    select *,case when demand=0 then 10 else greatest(18,least(500,12+studied/demand)) end stock
    from counts
  )
  select coalesce(jsonb_agg(jsonb_build_object('track',track,'level',level,'available',available,'target',stock)),'[]')
    from (select * from targets where available<stock order by (demand>0) desc,stock-available desc,available,ordinal,track limit 4) next;
$$;

create or replace function public.publish_course_lessons(candidates jsonb)
returns integer language plpgsql security definer set search_path=''
as $$
declare body jsonb; entry_id text; written int:=0; language_key text; band text;
begin
  if jsonb_typeof(candidates) is distinct from 'array' or jsonb_array_length(candidates)>4 or pg_column_size(candidates)>190000
    then raise exception 'Invalid course batch'; end if;
  perform pg_catalog.pg_advisory_xact_lock(584913);
  for body in select value from jsonb_array_elements(candidates) loop
    begin
      language_key:=body->>'track'; band:=body->>'level';
      perform learning_private.validate_content('lesson',body);
      if length(body->>'explanation')<220 or length(body->>'model')<90 or jsonb_array_length(body->'examples')<2
        or not body ? 'speaking' or coalesce(body->>'skill','') not in ('Reading','Writing','Speaking','Listening','Grammar','Vocabulary')
        then continue; end if;
      if exists(select 1 from public.lessons l where l.data->>'track'=language_key and
        (learning_private.normal_word(l.data->>'title')=learning_private.normal_word(body->>'title')
         or learning_private.normal_word(l.data->>'prompt')=learning_private.normal_word(body->>'prompt'))) then continue; end if;
      if (select count(*) from public.lessons l where l.published and l.data->>'track'=language_key and l.data->>'level'=band)>=500 then continue; end if;
      entry_id:=gen_random_uuid()::text;
      body:=body||jsonb_build_object('id',entry_id);
      insert into learning_private.editorial_entries(id,type,stage,data,origin) values(entry_id,'lesson','published',body,'gemini');
      insert into learning_private.editorial_versions(id,revision,stage,data) values(entry_id,1,'published',body);
      perform learning_private.apply_publication(entry_id,'lesson',body,true);
      written:=written+1;
    exception when raise_exception or invalid_datetime_format or invalid_text_representation then continue;
    end;
  end loop;
  return written;
end;
$$;

create table learning_private.daily_retry_requests (
  day date primary key,
  tries integer not null,
  last_at timestamptz not null
);
alter table learning_private.daily_retry_requests enable row level security;

create function public.reserve_daily_retry()
returns date language plpgsql security definer set search_path=''
as $$
declare today date:=learning_private.common_today(); reserved date;
begin
  if not exists(select 1 from learning_private.generation_settings where enabled) then return null; end if;
  if (select count(*) from learning_private.shared_editions d where d.day in (today,today+1)
    and d.quiz is not null and d.knowledge is not null and
    (select count(*) from learning_private.shared_words w where w.day=d.day)=10)=2 then return null; end if;
  insert into learning_private.daily_retry_requests(day,tries,last_at) values(today,1,now())
    on conflict(day) do update set tries=daily_retry_requests.tries+1,last_at=now()
    where daily_retry_requests.tries<3 and daily_retry_requests.last_at<now()-interval '1 hour'
    returning day into reserved;
  return reserved;
end;
$$;
revoke execute on function public.reserve_daily_retry() from public,anon,authenticated;
grant execute on function public.reserve_daily_retry() to service_role;
commit;
