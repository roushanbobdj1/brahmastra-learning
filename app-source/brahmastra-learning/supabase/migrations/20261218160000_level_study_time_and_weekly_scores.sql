-- Applied to production as 20261218080708; ordered after the unified level migration in source.
-- Private active-study counters. No client-controlled duration or rank points.
create table if not exists learning_private.level_study_clock (
 user_id uuid not null references auth.users(id) on delete cascade,
 study_day date not null,
 seconds integer not null default 0 check(seconds between 0 and 86400),
 last_seen timestamptz not null,
 session_id uuid not null,
 primary key(user_id,study_day)
);
alter table learning_private.level_study_clock enable row level security;
revoke all on learning_private.level_study_clock from public,anon,authenticated;
create or replace function public.level_study_ping(session_token uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); ts timestamptz:=clock_timestamp(); tz text; d date; before_row learning_private.level_study_clock; duration integer:=0; total integer;
begin
 perform learning_private.require_level_path(learner);
 if session_token is null then raise exception 'Invalid session';end if;
 select timezone into tz from public.profiles where user_id=learner;
 if tz is null or not exists(select 1 from pg_timezone_names where name=tz) then tz:='Asia/Kolkata';end if;
 d:=(ts at time zone tz)::date;
 perform pg_advisory_xact_lock(hashtextextended('level-clock:'||learner::text,0));
 select * into before_row from learning_private.level_study_clock where user_id=learner and study_day=d;
 if found and before_row.session_id=session_token and ts>=before_row.last_seen and ts-before_row.last_seen<=interval '45 seconds' then
   duration:=floor(extract(epoch from ts-before_row.last_seen))::integer;
 end if;
 insert into learning_private.level_study_clock(user_id,study_day,seconds,last_seen,session_id)
 values(learner,d,duration,ts,session_token)
 on conflict(user_id,study_day) do update set seconds=least(86400,learning_private.level_study_clock.seconds+excluded.seconds),last_seen=greatest(learning_private.level_study_clock.last_seen,excluded.last_seen),session_id=excluded.session_id
 returning seconds into total;
 return total;
end$$;
revoke all on function public.level_study_ping(uuid) from public,anon,authenticated;
grant execute on function public.level_study_ping(uuid) to authenticated;
create or replace function public.level_study_time()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare learner uuid:=auth.uid();tz text;d date;
begin
 perform learning_private.require_level_path(learner);
 select timezone into tz from public.profiles where user_id=learner;
 if tz is null or not exists(select 1 from pg_timezone_names where name=tz) then tz:='Asia/Kolkata';end if;
 d:=(now() at time zone tz)::date;
 return jsonb_build_object('secondsToday',coalesce((select seconds from learning_private.level_study_clock where user_id=learner and study_day=d),0),
 'passedDays',(select count(distinct (finished_at at time zone tz)::date) from learning_private.level_attempts where user_id=learner and passed and finished_at is not null));
end$$;
revoke all on function public.level_study_time() from public,anon,authenticated;
grant execute on function public.level_study_time() to authenticated;

create or replace function public.level_weekly_scoreboard()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare learner uuid:=auth.uid(); w date;
begin
 perform learning_private.require_level_path(learner);
 w:=date_trunc('week',now() at time zone 'Asia/Kolkata')::date;
 return (with scores as (
 select p.user_id,p.display_name,(q.result->>'score')::integer score
 from public.learning_plans p join learning_private.weekly_quizzes q using(user_id)
 where p.leaderboard and q.week_start=w and q.result is not null and q.result->>'total'='30'
 and q.result->>'score' ~ '^([0-9]|[12][0-9]|30)$'
 and not exists(select 1 from learning_private.content_admins a where a.user_id=p.user_id)
 ), ranks as (
 select *,rank() over(order by score desc) position from scores
 ) select jsonb_build_object('week',w,'entries',coalesce((select jsonb_agg(jsonb_build_object('name',display_name,'position',position,'score',score,'mine',user_id=learner) order by position,display_name,user_id) from (select * from ranks order by position,display_name,user_id limit 100) x),'[]'::jsonb),'my_rank',(select position from ranks where user_id=learner)));
end$$;
revoke all on function public.level_weekly_scoreboard() from public,anon,authenticated;
grant execute on function public.level_weekly_scoreboard() to authenticated;
