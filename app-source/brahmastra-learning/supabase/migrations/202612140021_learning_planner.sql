begin;
create table learning_private.planner_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check(purpose in ('placement','roadmap')),
  day date not null,
  attempts integer not null,
  last_at timestamptz not null default now(),
  primary key (user_id,purpose,day)
);
create table learning_private.course_guidance (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preference_version timestamptz not null,
  roadmap jsonb not null,
  created_at timestamptz not null default now()
);
alter table learning_private.planner_requests enable row level security;
alter table learning_private.course_guidance enable row level security;

create function public.reserve_learning_planner(learner uuid, purpose_key text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare reserved integer; plan public.learning_plans;
begin
  if learner is null or purpose_key not in ('placement','roadmap')
    or exists(select 1 from learning_private.content_admins where user_id=learner) then raise exception 'Learner access required'; end if;
  if purpose_key='roadmap' then
    perform learning_private.require_learner(learner);
    select * into plan from public.learning_plans where user_id=learner;
    if exists(select 1 from learning_private.course_guidance g where g.user_id=learner and g.preference_version=plan.updated_at
      and g.created_at>=now()-interval '7 days') then return jsonb_build_object('ready',true); end if;
  end if;
  insert into learning_private.planner_requests(user_id,purpose,day,attempts) values(learner,purpose_key,learning_private.learner_day(learner),1)
    on conflict(user_id,purpose,day) do update set attempts=planner_requests.attempts+1,last_at=now()
    where planner_requests.attempts<case when purpose_key='placement' then 3 else 5 end
      and planner_requests.last_at<now()-interval '1 minute'
    returning attempts into reserved;
  if reserved is null then raise exception 'The learning planner is busy. Try again shortly'; end if;
  if purpose_key='placement' then return '{}'::jsonb; end if;
  return jsonb_build_object('version',plan.updated_at,'language',plan.language,'start',plan.start_level,
    'target',plan.target_level,'days',plan.target_days,'minutes',plan.minutes,
    'review',(select coalesce(jsonb_agg(items),'[]') from (
      select l.data->>'title' as title,a.score from public.lesson_attempts a join public.lessons l on l.id=a.lesson_id
      where a.user_id=learner and a.status='retry' order by a.created_at desc limit 5) items));
end;
$$;

create function public.save_course_guidance(learner uuid, version_key timestamptz, guidance jsonb)
returns void language plpgsql security definer set search_path=''
as $$
begin
  perform learning_private.require_learner(learner);
  if pg_column_size(guidance)>10000 or jsonb_typeof(guidance->'milestones') is distinct from 'array'
    or jsonb_array_length(guidance->'milestones')<>3 or jsonb_typeof(guidance->'skills') is distinct from 'array'
    or (select count(distinct skill) from jsonb_array_elements_text(guidance->'skills') skill
        where skill in ('Reading','Writing','Speaking','Listening','Grammar','Vocabulary'))<>6 then
    raise exception 'Invalid roadmap';
  end if;
  if not exists(select 1 from public.learning_plans where user_id=learner and updated_at=version_key) then return; end if;
  insert into learning_private.course_guidance values(learner,version_key,guidance,now())
    on conflict(user_id) do update set roadmap=excluded.roadmap,preference_version=excluded.preference_version,created_at=now()
    where course_guidance.preference_version<=excluded.preference_version;
end;
$$;

create function public.get_course_guidance()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare learner uuid:=auth.uid();
begin
  perform learning_private.require_learner(learner);
  return (select g.roadmap from learning_private.course_guidance g join public.learning_plans p using(user_id)
    where g.user_id=learner and g.preference_version=p.updated_at);
end;
$$;

create or replace function learning_private.skill_rank(learner uuid, skill text)
returns integer language sql stable set search_path=''
as $$
  select coalesce((
    select prioritised.position::integer
    from learning_private.course_guidance g join public.learning_plans p using(user_id)
      cross join lateral jsonb_array_elements_text(g.roadmap->'skills') with ordinality prioritised(name,position)
    where g.user_id=learner and g.preference_version=p.updated_at and prioritised.name=skill
  ),7);
$$;

revoke execute on function public.reserve_learning_planner(uuid,text),public.save_course_guidance(uuid,timestamptz,jsonb),public.get_course_guidance()
  from public,anon,authenticated;
grant execute on function public.reserve_learning_planner(uuid,text),public.save_course_guidance(uuid,timestamptz,jsonb) to service_role;
grant execute on function public.get_course_guidance() to authenticated;
commit;
