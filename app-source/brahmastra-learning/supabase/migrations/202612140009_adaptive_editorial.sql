begin;

alter table learning_private.generation_runs add column adaptive_result jsonb;

-- Count fresh inventory using the quiz modes and scheduling dates used by assignment.
create function learning_private.editorial_demand(day_of date, limits jsonb)
returns jsonb language sql stable set search_path = ''
as $$
  with dates as (
    select day_of - (extract(isodow from day_of)::int - 1) as week_of
  ), recent_assignments as (
    select 'daily' as mode, day as period, questions from learning_private.daily_quiz
      where day between day_of - 6 and day_of
    union all
    select 'weekly', week_start, questions from learning_private.weekly_quizzes, dates
      where week_start between week_of - 21 and week_of
  ), overused as (
    select mode, item->>'id' as id from recent_assignments
      cross join lateral jsonb_array_elements(questions) item
      group by mode, item->>'id'
      having count(distinct period) >= case when mode = 'daily' then 3 else 2 end
  ), bank as (
    select id, kind, data from learning_private.questions where published
    union all
    select id, kind, data || '{"mode":"weekly"}'::jsonb from learning_private.weekly_language_questions
  ), classified as (
    select id,
      case when data->>'category' = 'Current affairs' then 'current' else kind end as category,
      case when kind in ('en','hi') then data->>'level' else null end as level,
      coalesce(data->>'mode', 'both') as mode, coalesce(data->>'scheduledFor', '') as scheduled_for,
      data->>'eventDate' as event_date, data->>'source' as source,
      (data->>'sourceCheckedAt' = day_of::text or data->>'verifiedAt' = day_of::text) as checked_today
    from bank
  ), eligible as (
    select category, level,
      count(distinct b.id) filter (
        where mode in ('both','daily') and scheduled_for <= day_of::text
          and not exists (select 1 from overused o where o.mode='daily' and o.id=b.id)
      )::int as daily,
      count(distinct b.id) filter (
        where mode in ('both','weekly') and scheduled_for <= dates.week_of::text
          and not exists (select 1 from overused o where o.mode='weekly' and o.id=b.id)
      )::int as weekly
    from classified b cross join dates
    where category in ('en','hi','gk') or
      (category='current' and checked_today and source ~ '^https://[^[:space:]]+$'
        and event_date between (day_of - 7)::text and day_of::text)
    group by category, level
  ), targets as (
    select category, level, ordinal::int, 12 as daily_target, 12 as weekly_target
    from (values ('en'),('hi')) languages(category)
    cross join unnest(array['Beginner','Foundation','Intermediate','Advanced','Master'])
      with ordinality levels(level,ordinal)
    union all select 'gk',null,1,12,12
    union all select 'current',null,1,1,0
  ), coverage as (
    select t.*, coalesce(e.daily,0) as daily, coalesce(e.weekly,0) as weekly,
      greatest(t.daily_target-coalesce(e.daily,0),t.weekly_target-coalesce(e.weekly,0),0) as gap
    from targets t left join eligible e on t.category=e.category and t.level is not distinct from e.level
    where coalesce((limits->>t.category)::int,0)>0
  ), slots as (
    select category, level, round, ordinal,
      row_number() over (partition by category order by round, gap desc, ordinal) as slot
    from coverage cross join lateral generate_series(1,gap) round
  )
  select jsonb_build_object(
    'coverage', coalesce((select jsonb_agg(to_jsonb(c) order by category,ordinal) from coverage c),'[]'),
    'jobs', coalesce((select jsonb_agg(to_jsonb(j) order by category) from (
      select category,count(*)::int as count,
        coalesce(jsonb_agg(level order by slot) filter (where level is not null),'[]') as levels
      from slots where slot <= (limits->>category)::int group by category
    ) j),'[]')
  );
$$;

create function public.plan_editorial_run(run_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select learning_private.editorial_demand(r.day, s.counts)
    from learning_private.generation_runs r cross join learning_private.generation_settings s
    where r.id=run_id and r.scope in ('scheduled','refill') and r.status='running';
$$;

create function public.finish_adaptive_editorial_run(run_id uuid, candidates jsonb, report jsonb)
returns integer language plpgsql security definer set search_path = ''
as $$
declare saved integer; requested integer := (report->>'requested')::int; active boolean; publish_enabled boolean;
begin
  if requested is null or requested not between 0 and 24 then raise exception 'Invalid editorial report'; end if;
  select auto_language into publish_enabled from learning_private.generation_settings for share;
  select status='running' into active from learning_private.generation_runs
    where id=run_id and scope in ('scheduled','refill') for update;
  if not found then raise exception 'Unknown scheduled generation run'; end if;
  saved := public.finish_editorial_run(run_id,candidates,true);
  if active then
    update learning_private.generation_runs
      set status=case when requested=0 then 'completed' else status end,
          adaptive_result=report || jsonb_build_object('saved',saved,'published',case when publish_enabled then saved else 0 end,'retry',saved<requested)
      where id=run_id;
  end if;
  return saved;
end;
$$;
revoke execute on function public.plan_editorial_run(uuid),public.finish_adaptive_editorial_run(uuid,jsonb,jsonb)
  from public,anon,authenticated;
grant execute on function public.plan_editorial_run(uuid),public.finish_adaptive_editorial_run(uuid,jsonb,jsonb)
  to service_role;

create or replace function public.reserve_editorial_run(run_scope text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  local_now timestamp:=now() at time zone 'Asia/Kolkata';
  run learning_private.generation_runs; settings learning_private.generation_settings; recent jsonb; coverage jsonb;
begin
  if run_scope is null or run_scope not in ('manual','scheduled','refill') then raise exception 'Invalid scope'; end if;
  select * into settings from learning_private.generation_settings for update;
  update learning_private.generation_runs set status='failed',finished_at=now()
    where status='running' and started_at<now()-interval '5 minutes';
  if exists(select 1 from learning_private.generation_runs where status='running') then return null; end if;
  if run_scope in ('scheduled','refill') and (not settings.enabled or local_now::time<settings.run_time) then return null; end if;
  if run_scope='refill' and (not settings.auto_language or not exists (
    select 1 from learning_private.generation_runs r
      where r.scope='scheduled' and r.day=local_now::date
        and r.adaptive_result->>'retry'='true' and r.finished_at<=now()-interval '30 minutes'
  )) then return null; end if;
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

-- Keep one delayed attempt per day. The reserve RPC repeats these checks under its lock.
select cron.schedule('brahmastra-current-refill','*/5 * * * *',$job$
  select net.http_post(
    url := (select rtrim(decrypted_secret,'/') from vault.decrypted_secrets where name='brahmastra_project_url' limit 1) || '/functions/v1/editorial-ai',
    headers := jsonb_build_object('Content-Type','application/json','x-editorial-cron',
      (select decrypted_secret from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret' limit 1)),
    body := '{"refill":true,"category":"current"}'::jsonb, timeout_milliseconds := 60000
  )
  where exists (select 1 from learning_private.generation_settings where enabled and auto_language)
    and exists (select 1 from learning_private.generation_runs r where r.scope='scheduled'
      and r.day=(now() at time zone 'Asia/Kolkata')::date and r.adaptive_result->>'retry'='true'
      and r.finished_at<=now()-interval '30 minutes')
    and not exists (select 1 from learning_private.generation_runs r where r.scope='refill'
      and r.day=(now() at time zone 'Asia/Kolkata')::date);
$job$);

commit;
