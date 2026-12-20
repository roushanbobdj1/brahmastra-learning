-- Verified Math Speed Lab rounds, isolated from language XP.
create table public.math_rounds (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 day date not null,
 mode text not null check (mode in ('rapid','mental','record','survival','memory','daily')),
 topic text not null,
 level smallint not null check (level between 0 and 4),
 duration smallint not null check ((mode='rapid' and duration in (30,60,120)) or (mode<>'rapid' and duration=0)),
 seed bigint not null check (seed between 0 and 4294967295),
 started_at timestamptz not null default clock_timestamp(),
 finished_at timestamptz,
 result jsonb,
 xp integer not null default 0 check (xp between 0 and 2000),
 check ((finished_at is null and result is null and xp=0) or (finished_at is not null and result is not null))
);
alter table public.math_rounds enable row level security;
revoke all on public.math_rounds from public, anon, authenticated;
grant select,insert,update,delete on public.math_rounds to service_role;
create index math_rounds_user_started on public.math_rounds(user_id,started_at desc);
create index math_rounds_user_completed on public.math_rounds(user_id,finished_at desc) where finished_at is not null;
create index math_rounds_rank on public.math_rounds(day,level,user_id) include(xp) where finished_at is not null and xp>0;
create or replace function public.math_start_round(p_user uuid,p_mode text,p_topic text,p_level smallint,p_duration smallint,p_seed bigint,p_day date)
returns public.math_rounds language plpgsql security invoker set search_path='' as $$
declare r public.math_rounds;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,456789));
 if (select count(*) from public.math_rounds where user_id=p_user and started_at>clock_timestamp()-interval '1 hour')>=80 then
  raise exception 'Math round limit reached';
 end if;
 -- Delete only this user's expired abandoned rounds; completed history remains.
 delete from public.math_rounds where user_id=p_user and finished_at is null and started_at<clock_timestamp()-interval '1 day';
 insert into public.math_rounds(user_id,mode,topic,level,duration,seed,day)
 values(p_user,p_mode,p_topic,p_level,p_duration,p_seed,p_day) returning * into r;
 return r;
end; $$;
revoke all on function public.math_start_round(uuid,text,text,smallint,smallint,bigint,date) from public,anon,authenticated;
grant execute on function public.math_start_round(uuid,text,text,smallint,smallint,bigint,date) to service_role;
create or replace function public.math_finish_round(p_user uuid,p_id uuid,p_result jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.math_rounds; reward integer;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,456789));
 select * into r from public.math_rounds where id=p_id and user_id=p_user for update;
 if not found then raise exception 'Round not found'; end if;
 if r.finished_at is not null then return r.result; end if;
 if r.started_at<clock_timestamp()-interval '1 hour' then raise exception 'Round expired'; end if;
 reward:=(p_result->>'correct')::integer*10;
 if r.mode='daily' and exists(select 1 from public.math_rounds where user_id=p_user and mode='daily' and day=r.day and finished_at is not null) then reward:=0; end if;
 update public.math_rounds set result=p_result||jsonb_build_object('verified',true,'xp',reward),xp=reward,finished_at=clock_timestamp() where id=p_id returning * into r;
 return r.result;
end; $$;
revoke all on function public.math_finish_round(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.math_finish_round(uuid,uuid,jsonb) to service_role;
create or replace function public.math_history()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('entries',coalesce((select jsonb_agg(result order by finished_at desc) from
  (select result,finished_at from public.math_rounds where user_id=auth.uid() and finished_at is not null order by finished_at desc limit 500) s),'[]'::jsonb),
 'xp',coalesce((select sum(xp) from public.math_rounds where user_id=auth.uid() and finished_at is not null),0));
$$;
revoke all on function public.math_history() from public,anon,authenticated;
grant execute on function public.math_history() to authenticated;
create or replace function public.math_rank(p_period text,p_level smallint)
returns table(player text, xp bigint, rounds bigint, is_you boolean) language sql stable security definer set search_path='' as $$
 select 'Player '||upper(substr(md5(r.user_id::text),1,8)),sum(r.xp),count(*),r.user_id=auth.uid()
 from public.math_rounds r
 where auth.uid() is not null and exists(select 1 from public.learning_plans lp where lp.user_id=r.user_id and lp.leaderboard is true) and r.finished_at is not null and r.xp>0 and r.level=p_level
 and r.day >= case p_period when 'day' then (now() at time zone 'Asia/Kolkata')::date
 when 'week' then date_trunc('week',now() at time zone 'Asia/Kolkata')::date
 when 'month' then date_trunc('month',now() at time zone 'Asia/Kolkata')::date else 'infinity'::date end
 group by r.user_id order by sum(r.xp) desc, count(*) asc, r.user_id limit 30;
$$;
revoke all on function public.math_rank(text,smallint) from public,anon,authenticated;
grant execute on function public.math_rank(text,smallint) to authenticated;
