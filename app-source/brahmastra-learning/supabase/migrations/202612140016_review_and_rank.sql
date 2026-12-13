begin;

create table learning_private.weekly_generation_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  week date not null,
  requested_at timestamptz not null default now(),
  primary key (user_id,week)
);
alter table learning_private.weekly_generation_requests enable row level security;

create function public.reserve_weekly_review(learner uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  week_of date:=date_trunc('week',learning_private.learner_day(learner))::date;
  material jsonb;
begin
  perform learning_private.require_learner(learner);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(learner::text,89119));
  if exists(select 1 from learning_private.weekly_quizzes where user_id=learner and week_start=week_of) then
    return jsonb_build_object('week',week_of,'existing',true);
  end if;
  select jsonb_agg(l.data) into material
    from (select lessons.data from public.lesson_progress p join public.lessons on lessons.id=p.lesson_id
      where p.user_id=learner and p.completed_day<=learning_private.learner_day(learner)
      order by p.completed_day desc,p.lesson_id limit 10) l;
  if material is null then raise exception 'Complete a course lesson before starting your weekly test'; end if;
  if exists(select 1 from learning_private.weekly_generation_requests where user_id=learner and week=week_of
    and requested_at>now()-interval '2 minutes') then
    raise exception 'Weekly test generation is in progress. Try again in two minutes';
  end if;
  insert into learning_private.weekly_generation_requests(user_id,week) values(learner,week_of)
    on conflict(user_id,week) do update set requested_at=now();
  return jsonb_build_object('week',week_of,'lessons',material);
end;
$$;

create function public.publish_weekly_review(learner uuid, week_of date, items jsonb)
returns void language plpgsql security definer set search_path=''
as $$
declare item jsonb;
begin
  perform learning_private.require_learner(learner);
  if not exists(select 1 from learning_private.weekly_generation_requests where user_id=learner and week=week_of)
    or jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items)<>30 or pg_column_size(items)>90000 then
    raise exception 'Invalid weekly test';
  end if;
  if (select count(distinct learning_private.normal_word(v->>'prompt')) from jsonb_array_elements(items) v)<>30
    or (select count(distinct v->>'id') from jsonb_array_elements(items) v)<>30 then
    raise exception 'Weekly test questions must be distinct';
  end if;
  for item in select value from jsonb_array_elements(items) loop
    if not exists(select 1 from public.lesson_progress p join public.lessons l on l.id=p.lesson_id
      where p.user_id=learner and p.lesson_id=item->>'lessonId' and p.completed_day<=week_of+6
        and l.data->>'track'=item->>'kind') then raise exception 'Weekly test contains an unstudied lesson'; end if;
    if coalesce(item->>'answer','') !~ '^[0-3]$' or jsonb_typeof(item->'options') is distinct from 'array'
      or jsonb_array_length(item->'options')<>4
      or (select count(distinct learning_private.normal_word(v)) from jsonb_array_elements_text(item->'options') v)<>4
      or coalesce(char_length(item->>'explanation'),0) not between 6 and 1500 then raise exception 'Invalid weekly question'; end if;
  end loop;
  insert into learning_private.weekly_quizzes(user_id,week_start,questions) values(learner,week_of,items)
    on conflict do nothing;
end;
$$;

create or replace function public.get_weekly_quiz(default_timezone text)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare learner uuid:=auth.uid(); week_of date:=date_trunc('week',learning_private.learner_day(learner))::date;
begin
  perform learning_private.require_learner(learner);
  return (select jsonb_build_object('day',week_start,'questions',learning_private.public_questions(questions),'result',result)
    from learning_private.weekly_quizzes where user_id=learner and week_start=week_of);
end;
$$;

create function public.study_leaderboard(category text)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare learner uuid:=auth.uid(); today date:=learning_private.common_today(); monday date;
begin
  perform learning_private.require_learner(learner);
  if category not in ('weekly','overall','streak') then raise exception 'Invalid category'; end if;
  monday:=date_trunc('week',today)::date;
  return (
    with participants as (
      select p.user_id,p.display_name,learning_private.learner_day(p.user_id) local_day
      from public.learning_plans p where p.leaderboard and not exists(
        select 1 from learning_private.content_admins a where a.user_id=p.user_id)
    ), seconds as (
      select t.user_id,count(*)*15 overall,
        count(*) filter(where ((to_timestamp(t.slot*15) at time zone 'Asia/Kolkata')::date)>=monday)*15 weekly
      from learning_private.study_ticks t join participants p using(user_id) group by t.user_id
    ), streak_rows as (
      select d.user_id,d.completed_on,d.completed_on+row_number() over(partition by d.user_id order by d.completed_on desc)::int grp
      from learning_private.study_days d join participants using(user_id) where d.completed_on is not null
    ), streaks as (
      select distinct on (s.user_id) s.user_id,count(*) streak,max(s.completed_on) last_day
      from streak_rows s group by s.user_id,s.grp order by s.user_id,last_day desc
    ), counts as (
      select p.user_id,p.display_name,coalesce(s.overall,0) overall,coalesce(s.weekly,0) weekly,
        case when k.last_day>=p.local_day-1 then k.streak else 0 end streak
      from participants p left join seconds s using(user_id) left join streaks k using(user_id)
    ), ranks as (
      select *,rank() over(order by case category when 'weekly' then weekly when 'overall' then overall else streak end desc) position
      from counts where case category when 'weekly' then weekly when 'overall' then overall else streak end>0
    )
    select jsonb_build_object('entries',coalesce((select jsonb_agg(jsonb_build_object(
      'name',display_name,'position',position,'weekly',weekly,'overall',overall,'streak',streak,'mine',user_id=learner)
      order by position,display_name) from (select * from ranks order by position,display_name,user_id limit 100) leaders),'[]'),
      'my_rank',(select position from ranks where user_id=learner))
  );
end;
$$;

revoke execute on function public.reserve_weekly_review(uuid),public.publish_weekly_review(uuid,date,jsonb) from public,anon,authenticated;
grant execute on function public.reserve_weekly_review(uuid),public.publish_weekly_review(uuid,date,jsonb) to service_role;
revoke execute on function public.study_leaderboard(text) from public,anon,authenticated;
grant execute on function public.study_leaderboard(text) to authenticated;
commit;
