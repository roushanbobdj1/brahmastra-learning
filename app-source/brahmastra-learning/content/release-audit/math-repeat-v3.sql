-- Additive rollout for versioned Math Speed Lab repeat history.
-- Old in-flight rounds and clients remain on the original engine.
alter table public.math_rounds add column engine_version smallint not null default 2 check (engine_version in (2,3));
alter table public.math_rounds add column recent_question_keys jsonb not null default '[]'::jsonb
 check (jsonb_typeof(recent_question_keys)='array' and jsonb_array_length(recent_question_keys)<=1000);
create function public.math_start_round_v3(p_user uuid,p_mode text,p_topic text,p_level smallint,p_duration smallint,p_seed bigint,p_day date)
returns public.math_rounds language plpgsql security invoker set search_path='' as $$
declare r public.math_rounds; recent jsonb := '[]'::jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,456789));
 if p_mode<>'daily' then
  with rounds as (
   select id,finished_at,result from public.math_rounds where user_id=p_user and finished_at is not null and engine_version=3
   order by finished_at desc,id desc limit 500
  ), keys as (
   select v,finished_at,id,ord from rounds cross join lateral jsonb_array_elements_text(coalesce(result->'questionKeys','[]'::jsonb)) with ordinality as k(v,ord)
   where v ~ '^[0-9a-f]{8}$'
  ), latest as (
   select distinct on (v) v,finished_at,id,ord from keys order by v,finished_at desc,id desc,ord desc
  ), bounded as (
   select * from latest order by finished_at desc,id desc,ord desc limit 1000
  )
  select coalesce(jsonb_agg(v order by finished_at,id,ord),'[]'::jsonb) into recent from bounded;
 end if;
 r:=public.math_start_round(p_user,p_mode,p_topic,p_level,p_duration,p_seed,p_day);
 update public.math_rounds set engine_version=3,recent_question_keys=recent where id=r.id and user_id=p_user returning * into r;
 return r;
end; $$;
revoke all on function public.math_start_round_v3(uuid,text,text,smallint,smallint,bigint,date) from public,anon,authenticated;
grant execute on function public.math_start_round_v3(uuid,text,text,smallint,smallint,bigint,date) to service_role;
