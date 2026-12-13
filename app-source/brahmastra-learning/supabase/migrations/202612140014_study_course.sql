begin;

alter table public.learning_plans add constraint learning_plan_level_order check (
  array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'], start_level)
  <= array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'], target_level)
) not valid;
alter table public.learning_plans add column theme text not null default 'violet'
  check (theme in ('violet','ocean','sunset','forest'));
revoke update on public.learning_plans from authenticated;
grant update (display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard,updated_at,theme)
  on public.learning_plans to authenticated;

create table learning_private.study_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  number integer not null check (number > 0),
  target_minutes integer not null,
  assigned_on date not null,
  completed_on date,
  primary key (user_id, number),
  unique (user_id, completed_on)
);
create unique index one_open_study_day on learning_private.study_days(user_id) where completed_on is null;

create table learning_private.study_tasks (
  user_id uuid not null,
  day_number integer not null,
  position integer not null,
  lesson_id text not null references public.lessons(id),
  minutes integer not null check (minutes > 0),
  primary key (user_id, day_number, position),
  unique (user_id, lesson_id),
  foreign key (user_id, day_number) references learning_private.study_days(user_id, number) on delete cascade
);
create table learning_private.study_drafts (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null references public.lessons(id),
  answer text not null check (char_length(answer) <= 2000),
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create table learning_private.study_ticks (
  user_id uuid not null references auth.users(id) on delete cascade,
  slot bigint not null,
  study_date date not null,
  primary key (user_id, slot)
);
create index study_ticks_dates on learning_private.study_ticks(user_id, study_date);
create table learning_private.study_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_ping timestamptz not null,
  device uuid not null
);
alter table learning_private.study_days enable row level security;
alter table learning_private.study_tasks enable row level security;
alter table learning_private.study_drafts enable row level security;
alter table learning_private.study_ticks enable row level security;
alter table learning_private.study_presence enable row level security;

create function learning_private.learner_day(learner uuid)
returns date language sql stable set search_path = ''
as $$
  select (now() at time zone coalesce(
    (select timezone from public.profiles where user_id=learner),'Asia/Kolkata'))::date;
$$;

create function learning_private.require_learner(learner uuid)
returns void language plpgsql stable set search_path = ''
as $$
begin
  if learner is null or exists(select 1 from learning_private.content_admins a where a.user_id=learner)
    or not exists(select 1 from public.learning_plans where user_id=learner)
  then raise exception 'Complete learner setup first'; end if;
end;
$$;

create function learning_private.skill_rank(learner uuid, skill text)
returns integer language sql stable set search_path=''
as $$ select 7 $$;

create function learning_private.assign_study_day(learner uuid)
returns void language plpgsql set search_path = ''
as $$
declare
  plan public.learning_plans;
  today date:=learning_private.learner_day(learner);
  day_number integer;
  done_days integer;
  tracks text[];
  track text;
  selected text[]:='{}';
  chosen record;
  spent integer:=0;
  start_rank integer;
  end_rank integer;
  preferred_rank integer;
  level_names text[]:=array['Beginner','Foundation','Intermediate','Advanced','Master'];
begin
  perform learning_private.require_learner(learner);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(learner::text,89116));
  if exists(select 1 from learning_private.study_days where user_id=learner
    and (completed_on is null or completed_on>=today)) then return; end if;
  select * into plan from public.learning_plans where user_id=learner;
  select count(*),coalesce(max(number),0)+1 into done_days,day_number
    from learning_private.study_days where user_id=learner;
  if done_days>=plan.target_days then return; end if;
  tracks:=case when plan.language='both' then array['en','hi'] else array[plan.language] end;
  start_rank:=array_position(level_names,plan.start_level);
  end_rank:=greatest(start_rank,array_position(level_names,plan.target_level));
  preferred_rank:=start_rank+least(end_rank-start_rank,
    (done_days*(end_rank-start_rank+1))/plan.target_days);
  -- Leave additional time at the current level after a recent assessment retry.
  if exists(select 1 from public.lesson_attempts where user_id=learner and status='retry'
      and created_at>=now()-interval '2 days') then
    preferred_rank:=greatest(start_rank,preferred_rank-1);
  end if;

  foreach track in array tracks loop
    select l.id,greatest(1,(l.data->>'minutes')::integer) as minutes into chosen
    from public.lessons l
    where l.published and l.data->>'track'=track
      and array_position(level_names,l.data->>'level') between start_rank and end_rank
      and not exists(select 1 from public.lesson_progress p where p.user_id=learner and p.lesson_id=l.id)
    order by abs(array_position(level_names,l.data->>'level')-preferred_rank),
      case when (l.data->>'minutes')::integer<=plan.minutes/cardinality(tracks) then 0 else 1 end,
      learning_private.skill_rank(learner,l.data->>'skill'),l.position,l.id limit 1;
    if not found then return; end if;
    selected:=array_append(selected,chosen.id);
    spent:=spent+chosen.minutes;
  end loop;

  for chosen in
    select l.id,greatest(1,(l.data->>'minutes')::integer) as minutes
    from public.lessons l
    where l.published and l.data->>'track'=any(tracks) and not (l.id=any(selected))
      and array_position(level_names,l.data->>'level') between start_rank and preferred_rank
      and not exists(select 1 from public.lesson_progress p where p.user_id=learner and p.lesson_id=l.id)
    order by abs(array_position(level_names,l.data->>'level')-preferred_rank),learning_private.skill_rank(learner,l.data->>'skill'),l.position,l.id
  loop
    if chosen.minutes<=plan.minutes-spent then
      selected:=array_append(selected,chosen.id);
      spent:=spent+chosen.minutes;
    end if;
    exit when spent>=plan.minutes;
  end loop;

  insert into learning_private.study_days(user_id,number,target_minutes,assigned_on)
    values(learner,day_number,plan.minutes,today);
  insert into learning_private.study_tasks(user_id,day_number,position,lesson_id,minutes)
    select learner,day_number,x.position,x.id,(l.data->>'minutes')::integer
    from unnest(selected) with ordinality x(id,position) join public.lessons l on l.id=x.id;
end;
$$;

create function learning_private.allowed_lesson(learner uuid, lesson_key text)
returns boolean language sql stable set search_path = ''
as $$
  select exists(select 1 from public.lesson_progress where user_id=learner and lesson_id=lesson_key)
    or lesson_key=(
      select t.lesson_id from learning_private.study_tasks t
      join learning_private.study_days d on (d.user_id,d.number)=(t.user_id,t.day_number)
      where d.user_id=learner and d.completed_on is null
        and not exists(select 1 from public.lesson_progress p where p.user_id=learner and p.lesson_id=t.lesson_id)
      order by t.position limit 1
    );
$$;

create or replace function public.reserve_tutor_attempt(learner uuid, lesson_key text, response_text text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare attempt_id uuid;
begin
  perform learning_private.require_learner(learner);
  if char_length(response_text) not between 30 and 4000 then
    raise exception 'Write at least 30 and at most 4000 characters';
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

create or replace function public.complete_lesson(lesson_key text, default_timezone text)
returns void language plpgsql security definer set search_path = ''
as $$
declare learner uuid:=auth.uid(); today date;
begin
  perform learning_private.require_learner(learner);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(learner::text,89116));
  if exists(select 1 from public.lesson_progress where user_id=learner and lesson_id=lesson_key) then return; end if;
  if not coalesce(learning_private.allowed_lesson(learner,lesson_key),false)
    then raise exception 'Complete the previous lesson first'; end if;
  if not exists(select 1 from public.lesson_attempts
    where user_id=learner and lesson_id=lesson_key and status='passed' and score>=80)
    then raise exception 'Pass the lesson assessment with at least 80 percent'; end if;
  today:=learning_private.learner_day(learner);
  insert into public.lesson_progress(user_id,lesson_id,completed_day) values(learner,lesson_key,today);
  delete from learning_private.study_drafts where user_id=learner and lesson_id=lesson_key;
  update learning_private.study_days d set completed_on=today
    where d.user_id=learner and d.completed_on is null
      and not exists(select 1 from learning_private.study_tasks t where t.user_id=learner and t.day_number=d.number
        and not exists(select 1 from public.lesson_progress p where p.user_id=learner and p.lesson_id=t.lesson_id));
end;
$$;
-- The score and completion commit together, even if the learner closes the app as feedback arrives.
create function learning_private.finish_passing_attempt()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status<>'passed' or new.score is null or new.score<80 then return new; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text,89116));
  if exists(select 1 from public.lesson_progress where user_id=new.user_id and lesson_id=new.lesson_id) then return new; end if;
  if not coalesce(learning_private.allowed_lesson(new.user_id,new.lesson_id),false) then
    raise exception 'Complete the previous lesson first';
  end if;
  insert into public.lesson_progress(user_id,lesson_id,completed_day)
    values(new.user_id,new.lesson_id,learning_private.learner_day(new.user_id));
  delete from learning_private.study_drafts where user_id=new.user_id and lesson_id=new.lesson_id;
  update learning_private.study_days d set completed_on=learning_private.learner_day(new.user_id)
    where d.user_id=new.user_id and d.completed_on is null
      and not exists(select 1 from learning_private.study_tasks t where t.user_id=d.user_id and t.day_number=d.number
        and not exists(select 1 from public.lesson_progress p where p.user_id=d.user_id and p.lesson_id=t.lesson_id));
  return new;
end;
$$;
create trigger finish_passing_attempt after update of status on public.lesson_attempts
  for each row when (old.status='pending' and new.status='passed')
  execute function learning_private.finish_passing_attempt();

create function public.get_study_course()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare learner uuid:=auth.uid(); today date:=learning_private.learner_day(learner);
begin
  perform learning_private.assign_study_day(learner);
  return jsonb_build_object(
    'today',today,
    'days',coalesce((select jsonb_agg((to_jsonb(d)-'user_id') || jsonb_build_object('tasks',(
      select jsonb_agg((to_jsonb(t)-'user_id'-'day_number') || jsonb_build_object('completed_on',p.completed_day) order by t.position)
      from learning_private.study_tasks t
      left join public.lesson_progress p on (t.user_id,t.lesson_id)=(p.user_id,p.lesson_id)
      where (t.user_id,t.day_number)=(d.user_id,d.number)
    )) order by d.number) from learning_private.study_days d where d.user_id=learner),'[]'::jsonb),
    'activity',coalesce((select jsonb_object_agg(study_date,seconds) from (
      select study_date,count(*)*15 seconds from learning_private.study_ticks where user_id=learner group by study_date
    ) totals),'{}'::jsonb),
    'attempts',coalesce((select jsonb_agg(jsonb_build_object('lesson_id',lesson_id,'status',status,
      'score',score,'created_at',created_at) order by created_at desc)
      from public.lesson_attempts where user_id=learner and status in ('passed','retry')),'[]'::jsonb)
  );
end;
$$;

create function public.study_draft(lesson_key text, body text default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare learner uuid:=auth.uid(); saved text;
begin
  perform learning_private.require_learner(learner);
  if not coalesce(learning_private.allowed_lesson(learner,lesson_key),false) then raise exception 'Lesson is locked'; end if;
  if body is not null then
    insert into learning_private.study_drafts(user_id,lesson_id,answer) values(learner,lesson_key,body)
    on conflict(user_id,lesson_id) do update set answer=excluded.answer,updated_at=now();
  end if;
  select answer into saved from learning_private.study_drafts where user_id=learner and lesson_id=lesson_key;
  return saved;
end;
$$;

create function public.study_heartbeat(device_key uuid, lesson_key text)
returns void language plpgsql security definer set search_path = ''
as $$
declare learner uuid:=auth.uid(); ping timestamptz:=clock_timestamp(); previous learning_private.study_presence;
begin
  perform learning_private.require_learner(learner);
  if device_key is null or not coalesce(learning_private.allowed_lesson(learner,lesson_key),false) then return; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(learner::text,89117));
  select * into previous from learning_private.study_presence where user_id=learner;
  if found and previous.device<>device_key and ping-previous.last_ping<interval '20 seconds' then return; end if;
  if previous.device=device_key and ping-previous.last_ping<interval '12 seconds' then return; end if;
  if previous.device=device_key and ping-previous.last_ping<=interval '20 seconds' then
    insert into learning_private.study_ticks(user_id,slot,study_date)
      values(learner,floor(extract(epoch from ping)/15),learning_private.learner_day(learner))
      on conflict do nothing;
  end if;
  insert into learning_private.study_presence(user_id,last_ping,device) values(learner,ping,device_key)
    on conflict(user_id) do update set last_ping=excluded.last_ping,device=excluded.device;
end;
$$;

revoke execute on function public.get_study_course(),public.study_draft(text,text),public.study_heartbeat(uuid,text)
  from public,anon,authenticated;
grant execute on function public.get_study_course(),public.study_draft(text,text),public.study_heartbeat(uuid,text)
  to authenticated;
revoke execute on function public.sunday_leaderboard(date) from authenticated;
commit;
