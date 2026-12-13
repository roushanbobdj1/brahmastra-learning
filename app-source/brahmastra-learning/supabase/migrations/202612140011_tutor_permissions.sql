begin;

grant select on public.lessons to service_role;
grant select, update on public.lesson_attempts to service_role;

-- Build the beginner path first; fill more advanced levels as the base grows.
create or replace function public.plan_course_lessons()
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
      order by ordinal,available,track),'[]'::jsonb)
  from (select * from coverage where available<10 order by ordinal,available,track limit 4) slots
$$;
revoke execute on function public.plan_course_lessons() from public,anon,authenticated;
grant execute on function public.plan_course_lessons() to service_role;

commit;
