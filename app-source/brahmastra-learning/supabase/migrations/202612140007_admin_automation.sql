begin;

-- Coverage reflects questions learners can actually receive, including their levels.
create or replace function public.reserve_editorial_run(run_scope text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  local_now timestamp:=now() at time zone 'Asia/Kolkata';
  run learning_private.generation_runs; settings learning_private.generation_settings; recent jsonb; coverage jsonb;
begin
  if run_scope is null or run_scope not in ('manual','scheduled') then raise exception 'Invalid scope'; end if;
  select * into settings from learning_private.generation_settings for update;
  update learning_private.generation_runs set status='failed',finished_at=now()
    where status='running' and started_at<now()-interval '5 minutes';
  if exists(select 1 from learning_private.generation_runs where status='running') then return null; end if;
  if run_scope='scheduled' and (not settings.enabled or local_now::time<settings.run_time) then return null; end if;
  if run_scope='manual' and (select count(*) from learning_private.generation_runs where day=local_now::date and scope='manual')>=5
    then return null; end if;
  insert into learning_private.generation_runs(scope) values(run_scope) on conflict do nothing returning * into run;
  if not found then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('kind',q.data->>'kind','prompt',q.data->>'prompt')),'[]') into recent
    from (select data from learning_private.editorial_entries where type='question' and stage<>'archived'
      order by changed_at desc limit 100) q;
  select coalesce(jsonb_agg(to_jsonb(c)),'[]') into coverage from (
    select case when data->>'category'='Current affairs' then 'current' else data->>'kind' end as kind,
      lower(data->>'topic') as topic, coalesce(data->>'level','General') as level, count(*) as total
    from learning_private.editorial_entries where type='question' and stage='published' group by 1,2,3
  ) c;
  return jsonb_build_object('id',run.id,'day',run.day,'settings',to_jsonb(settings),'recent',recent,'coverage',coverage);
end;
$$;


-- Prefer the newest sourced current affair in the daily GK slot; use regular GK if none is available.
create or replace function learning_private.quiz_snapshot(mode text, period date, track text, target_level text, learner uuid)
returns jsonb language sql stable set search_path = ''
as $$
  with history as (
    select questions from learning_private.daily_quiz
      where user_id=learner and day between period-21 and period
    union all
    select questions from learning_private.weekly_quizzes
      where user_id=learner and week_start between period-35 and period
  ), seen as (
    select item->>'id' as id,count(*) as uses
    from history cross join lateral jsonb_array_elements(questions) item group by 1
  ), bank as (
    select q.id,q.kind,q.data from learning_private.questions q
      where q.published and q.kind in (track,'gk','skill')
    union all
    select q.id,q.kind,q.data || jsonb_build_object('mode','weekly') from learning_private.weekly_language_questions q
      where mode='weekly' and q.kind=track
  ), candidates as (
    select b.*, coalesce(s.uses,0) as recent,
      coalesce(b.data->>'scheduledFor'=period::text,false) as pinned,
      case when b.kind=track and b.data->>'level' is not null then
        coalesce(abs(array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'],target_level) -
          array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'],b.data->>'level')),1)
        else 0 end as distance,
      (b.data->>'category'='Current affairs') is true as current_affairs,
      md5(period::text || ':' || coalesce(learner::text,'guest') || ':' || b.id) as rotation
    from bank b left join seen s on s.id=b.id
    where coalesce(b.data->>'mode','both') in ('both',mode)
      and (coalesce(b.data->>'scheduledFor','')='' or (b.data->>'scheduledFor')::date<=period)
      and (b.data->>'category' is distinct from 'Current affairs' or
        ((b.data->>'eventDate')::date between period-14 and period+case when mode='weekly' then 6 else 0 end))
  ), varied as (
    select *, row_number() over (partition by kind, lower(coalesce(data->>'topic',data->>'category','starter'))
      order by pinned desc,recent,distance,rotation,id) as topic_turn
    from candidates
  ), ranked as (
    select *, row_number() over (partition by kind order by pinned desc,case when kind='gk' then current_affairs::int else 0 end desc,
      coalesce(data->>'eventDate','') desc,recent,distance,topic_turn,rotation,id) as slot
    from varied
  )
  select jsonb_agg(data order by case kind when track then 0 when 'gk' then 1 else 2 end,slot)
  from ranked where slot<=case when kind=track then case when mode='weekly' then 6 else 3 end else 1 end
$$;


-- Report current affairs separately from timeless GK on the admin dashboard.
create or replace function public.editorial_overview()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare summary jsonb; logs jsonb; preferences jsonb;
begin
  perform learning_private.require_editor();
  select jsonb_build_object('drafts', count(*) filter (where stage='draft'),
    'published',(select count(*) from (
      select id from public.lessons where published union all select id from public.articles where published
      union all select id from learning_private.questions where published union all select id from learning_private.weekly_language_questions
    ) live),
    'questions',(select count(*) from (
      select id from learning_private.questions where published union all select id from learning_private.weekly_language_questions
    ) live_questions)) into summary
    from learning_private.editorial_entries;
  select coalesce(jsonb_agg(to_jsonb(r) order by started_at desc),'[]') into logs
    from (select * from learning_private.generation_runs order by started_at desc limit 12) r;
  select to_jsonb(s)-'id' into preferences from learning_private.generation_settings s;
  return summary || jsonb_build_object('runs',logs,'settings',preferences,'coverage',(
    select coalesce(jsonb_agg(to_jsonb(c) order by kind, topic),'[]') from (
      select case when data->>'category'='Current affairs' then 'current' else data->>'kind' end as kind, coalesce(data->>'topic', data->>'category','General practice') as topic, count(*) as total
      from (select data from learning_private.questions where published
        union all select data from learning_private.weekly_language_questions) live_questions group by 1,2
    ) c
  ));
end;
$$;


commit;
