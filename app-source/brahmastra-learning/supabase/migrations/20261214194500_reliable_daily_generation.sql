begin;

alter table learning_private.practice_generation_runs add column next_retry_at timestamptz not null default now();
alter table learning_private.generation_runs add column attempts integer not null default 0;
alter table learning_private.generation_runs add column next_retry_at timestamptz not null default now();

create or replace function public.reserve_practice_generation(batch_size integer default 2)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target_day date:=learning_private.common_today(); output jsonb;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
  if batch_size not between 1 and 5 then raise exception 'Invalid batch size'; end if;
  insert into learning_private.practice_generation_runs(run_day,step_number)
    select target_day,step from generate_series(1,150) step on conflict do nothing;
  with reserved as (
    select step_number from learning_private.practice_generation_runs
    where run_day=target_day and generated<5 and attempts<24
      and ((status='working' and last_started<now()-interval '5 minutes')
        or (status<>'working' and next_retry_at<=now()))
    order by attempts,
      step_number-learning_private.step_for_level(learning_private.level_for_step(step_number)),
      step_number for update skip locked limit batch_size
  ), updated as (
    update learning_private.practice_generation_runs r set status='working',attempts=attempts+1,last_started=now()
    from reserved where r.run_day=target_day and r.step_number=reserved.step_number
    returning r.step_number,r.generated,r.attempts
  ) select coalesce(jsonb_agg(jsonb_build_object('step',step_number,'needed',5-generated,'attempts',attempts)
    order by step_number),'[]'::jsonb) into output from updated;
  return jsonb_build_object('day',target_day,'jobs',output);
end;
$$;

create or replace function public.finish_practice_generation(day_key date, step_key integer, drafts jsonb, failure text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare item jsonb; accepted integer := 0; correct_index integer; options jsonb; prompt text;
  existing learning_private.practice_generation_runs; stable_id text;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required'; end if;
  select * into existing from learning_private.practice_generation_runs where run_day=day_key and step_number=step_key for update;
  if existing.run_day is null or existing.status<>'working' then raise exception 'No reserved generation run'; end if;
  if drafts is null then drafts := '[]'::jsonb; end if;
  if jsonb_typeof(drafts)<>'array' or jsonb_array_length(drafts)>5 then raise exception 'Invalid generation batch'; end if;
  for item in select value from jsonb_array_elements(drafts) value loop
    options := item->'options'; prompt := trim(item->>'prompt');
    if coalesce(item->>'policy_version','')<>'2'
      or coalesce(item->>'curriculum_day','') !~ '^[0-9]{1,2}$'
      or length(coalesce(item->>'skill',''))<3 then continue; end if;
    if (item->>'curriculum_day')::integer not between 1 and learning_private.practice_day_limit(step_key)
      then continue; end if;
    if item->>'language' not in ('en','hi') or item->>'type'<>'mcq' or prompt is null or length(prompt)<20
      or length(prompt)>500 or jsonb_typeof(options)<>'array' or jsonb_array_length(options)<>4
      or jsonb_typeof(item->'answer')<>'number' or length(coalesce(item->>'explanation',''))<25
      or length(coalesce(item->>'revision',''))<10 then continue; end if;
    correct_index := (item->>'answer')::integer;
    if correct_index not between 0 and 3 or
      (select count(distinct lower(trim(value))) from jsonb_array_elements_text(options) value)<>4 then continue; end if;
    stable_id := 'gemini-' || day_key || '-' || step_key || '-' || md5(lower(prompt));
    insert into learning_private.practice_bank(id,step_number,language,question,solution,source)
      values(stable_id,step_key,item->>'language',
        jsonb_build_object('type','mcq','language',item->>'language','prompt',prompt,'options',options,
          'explanation',item->>'explanation','revision',item->>'revision','policy_version',2,
          'curriculum_day',(item->>'curriculum_day')::integer,'skill',item->>'skill','reviewed',step_key>10),
        jsonb_build_object('type','mcq','value',options->correct_index),'gemini')
      on conflict do nothing;
    if found then accepted := accepted+1; end if;
  end loop;
  update learning_private.practice_generation_runs set generated=least(5,generated+accepted),
    status=case when generated+accepted>=5 then 'done' when attempts>=24 then 'failed' else 'partial' end,
    next_retry_at=now()+make_interval(mins=>least(60,power(2,least(attempts,6))::int)),
    last_error=left(coalesce(failure,case when accepted=0 then 'No valid unique questions accepted' end),300) where run_day=day_key and step_number=step_key;
  return (select jsonb_build_object('generated',generated,'status',status,'attempts',attempts)
    from learning_private.practice_generation_runs where run_day=day_key and step_number=step_key);
end;
$$;

create or replace function learning_private.daily_generation_demand(day_of date, limits jsonb)
returns jsonb language sql stable set search_path='' as $$
  with targets as (
    select category,greatest(0,coalesce((limits->>category)::int,0)) target
    from unnest(array['en','hi','gk','current']) category
  ), output as (
    select case when data->>'category'='Current affairs' then 'current' else data->>'kind' end category,count(*) total
    from learning_private.editorial_entries where type='question' and origin='gemini' and stage='published'
      and (changed_at at time zone 'Asia/Kolkata')::date=day_of group by 1
  )
  select jsonb_build_object('coverage',jsonb_agg(jsonb_build_object('category',t.category,'target',t.target,'generated',coalesce(o.total,0))),
    'jobs',coalesce(jsonb_agg(jsonb_build_object('category',t.category,'count',greatest(0,t.target-coalesce(o.total,0)),
      'levels',case when t.category in ('en','hi') then
        (select jsonb_agg(case when n%2=1 then 'Beginner' else 'Foundation' end) from generate_series(1,greatest(0,t.target-coalesce(o.total,0))::int) n)
        else '[]'::jsonb end)) filter(where t.target>coalesce(o.total,0)),'[]'::jsonb))
  from targets t left join output o using(category);
$$;
revoke all on function learning_private.daily_generation_demand(date,jsonb) from public,anon,authenticated;

create or replace function public.plan_editorial_run(run_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select learning_private.daily_generation_demand(r.day,s.counts)
    from learning_private.generation_runs r cross join learning_private.generation_settings s
    where r.id=run_id and r.scope in ('scheduled','refill') and r.status='running';
$$;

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
  if run_scope='manual' then
    if (select count(*) from learning_private.generation_runs where day=local_now::date and scope='manual')>=5 then return null; end if;
    insert into learning_private.generation_runs(scope,attempts) values('manual',1) returning * into run;
  else
    -- A published fallback edition is not proof that fresh output or six topics exist.
    if jsonb_array_length(learning_private.daily_generation_demand(local_now::date,settings.counts)->'jobs')=0
      and (select count(*) from learning_private.shared_editions d where d.day in (local_now::date,local_now::date+1)
        and jsonb_array_length(d.quiz)=10 and jsonb_array_length(d.knowledge)>=6
        and (select count(*) from learning_private.shared_words w where w.day=d.day)=10)=2 then return null; end if;
    select * into run from learning_private.generation_runs where day=local_now::date and scope='scheduled' for update;
    if run.id is not null and (run.attempts>=48 or run.next_retry_at>now()) then return null; end if;
    if run.id is null then
      insert into learning_private.generation_runs(scope,attempts) values('scheduled',1) returning * into run;
    else
      update learning_private.generation_runs set status='running',count=0,started_at=now(),finished_at=null,attempts=attempts+1
        where id=run.id returning * into run;
    end if;
  end if;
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

create or replace function public.finish_adaptive_editorial_run(run_id uuid, candidates jsonb, report jsonb)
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
          next_retry_at=now()+case when report->'reasons' @> '[{"code":"rate_limit"}]'::jsonb then interval '15 minutes' else interval '5 minutes' end,
          adaptive_result=report || jsonb_build_object('saved',saved,'published',case when publish_enabled then saved else 0 end,'retry',saved<requested)
      where id=run_id;
  end if;
  return saved;
end;
$$;
create or replace function public.finish_editorial_run(run_id uuid, candidates jsonb, succeeded boolean)
returns integer language plpgsql security definer set search_path = ''
as $$
declare run learning_private.generation_runs; entry jsonb; body jsonb; entry_type text; entry_stage text; entry_id text;
  written integer:=0; allow_automatic boolean; fingerprint text;
begin
  select * into run from learning_private.generation_runs where id=run_id for update;
  if not found then raise exception 'Unknown generation run'; end if;
  if run.status<>'running' then return run.count; end if;
  if succeeded and (jsonb_typeof(candidates) is distinct from 'array' or jsonb_array_length(candidates)>24 or pg_column_size(candidates)>400000)
    then raise exception 'Invalid generation batch'; end if;
  select auto_language into allow_automatic from learning_private.generation_settings;
  if succeeded then
    perform pg_catalog.pg_advisory_xact_lock(584912);
    for entry in select jsonb_array_elements(candidates) loop
      entry_type:=entry->>'type'; body:=entry->'data'; entry_id:=gen_random_uuid()::text;
      begin
        perform learning_private.validate_content(entry_type,body);
        if entry_type='question' then
          fingerprint:=regexp_replace(lower(body->>'prompt'),'[[:punct:][:space:]]','','g');
          if exists (select 1 from learning_private.editorial_entries e where e.type='question' and e.stage<>'archived'
            and e.data->>'kind'=body->>'kind'
            and regexp_replace(lower(e.data->>'prompt'),'[[:punct:][:space:]]','','g')=fingerprint) then continue; end if;
        end if;
      exception when raise_exception or invalid_datetime_format or datetime_field_overflow or invalid_text_representation then continue;
      end;
      body:=(body-'verified'-'verifiedAt')||jsonb_build_object('id',entry_id);
      entry_stage:=case when run.scope in ('scheduled','refill') and allow_automatic and entry_type='question'
        and (body->>'category' is distinct from 'Current affairs' or
          (coalesce(body->>'source','') like 'https://%' and body->>'eventDate' is not null))
        then 'published' else 'draft' end;
      if entry_stage='published' and body->>'category'='Current affairs' then
        body:=body||jsonb_build_object('sourceCheckedAt',learning_private.common_today(),'verifiedAt',learning_private.common_today());
      end if;
      insert into learning_private.editorial_entries(id,type,stage,data,origin) values(entry_id,entry_type,entry_stage,body,'gemini');
      insert into learning_private.editorial_versions(id,revision,stage,data) values(entry_id,1,entry_stage,body);
      if entry_stage='published' then perform learning_private.apply_publication(entry_id,entry_type,body,true); end if;
      written:=written+1;
    end loop;
  end if;
  update learning_private.generation_runs set status=case when succeeded and written>0 then 'completed' else 'failed' end,
    finished_at=now(),count=written where id=run_id;
  return written;
end;
$$;


create or replace function public.unassigned_daily_inventory()
returns jsonb language sql stable security definer set search_path=''
as $$
  select jsonb_build_object(
    'knowledge',(select count(*) from public.articles a where a.published and not exists(
      select 1 from learning_private.shared_editions e cross join lateral jsonb_array_elements(e.knowledge) k where k->>'id'=a.id)),
    'words',(select count(*) from public.vocabulary v where v.published and not exists(
      select 1 from learning_private.shared_words w where w.word_id=v.id)),
    'article_titles',coalesce((select jsonb_agg(title) from (
      select a.data->>'title' title from public.articles a order by position desc,id limit 150) topics),'[]'),
    'recent_words',coalesce((select jsonb_agg(en) from (
      select en from public.vocabulary order by created_at desc limit 300) words),'[]'));
$$;

create or replace function public.prepare_shared_edition(edition_day date)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  edition learning_private.shared_editions;
  selection jsonb;
  available integer; existing_topics jsonb; topic_slots integer;
begin
  if edition_day not between learning_private.common_today() and learning_private.common_today()+1 then
    raise exception 'Choose today or tomorrow';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(584915);
  insert into learning_private.shared_editions(day) values(edition_day) on conflict do nothing;
  select * into edition from learning_private.shared_editions where day=edition_day;

  if edition.quiz is null then
    with seen as (
      select distinct lower(btrim(q->>'prompt')) as prompt
      from learning_private.shared_editions d cross join lateral jsonb_array_elements(d.quiz) q
      where d.day between edition_day-21 and edition_day-1
    ), options as (
      select distinct on (lower(btrim(q.data->>'prompt'))) q.id,q.data,seen.prompt is not null as reused
      from learning_private.questions q left join seen on seen.prompt=lower(btrim(q.data->>'prompt'))
      where q.published and
        (q.kind in ('gk','skill') or coalesce(q.data->>'level','Beginner') in ('Beginner','Foundation'))
        and (not (q.data ? 'eventDate') or (q.data->>'eventDate' ~ '^\d{4}-\d{2}-\d{2}$'
          and q.data->>'eventDate' between (edition_day-7)::text and edition_day::text
          and q.data->>'source' like 'https://%' and q.data ? 'verifiedAt'))
      order by lower(btrim(q.data->>'prompt')),q.id
    ), ranked as (
      select *,row_number() over(partition by data->>'kind' order by reused,md5(edition_day::text||id)) as variety
      from options
    ), picked as (
      select data,reused,variety,id from ranked order by reused,variety,md5(edition_day::text||id) limit 10
    )
    select jsonb_agg(data order by reused,variety,md5(edition_day::text||id)) into selection from picked;
    if jsonb_array_length(selection)=10 then
      update learning_private.shared_editions set quiz=selection where day=edition_day;
    end if;
  end if;

  existing_topics:=coalesce(edition.knowledge,'[]'::jsonb);
  topic_slots:=greatest(0,6-jsonb_array_length(existing_topics));
  if topic_slots>0 or not exists(select 1 from jsonb_array_elements(existing_topics) k where k->>'category'='Current affairs') then
    with seen as (
      select q->>'id' as id
      from learning_private.shared_editions d cross join lateral jsonb_array_elements(d.knowledge) q
      where d.day<=edition_day
    ), choices as (
      select a.id,a.data,row_number() over(partition by a.data->>'category' order by md5(edition_day::text||a.id)) seq
      from public.articles a
      where a.published and not exists(select 1 from seen where seen.id=a.id)
        and (not (a.data ? 'eventDate') or (a.data->>'eventDate' between (edition_day-7)::text and edition_day::text
          and a.data->>'source' like 'https://%' and a.data ? 'verifiedAt'))
    ), verified_news as (
      select 'news-'||q.id as id,1 as seq,jsonb_build_object(
        'id','news-'||q.id,'kind','GK','category','Current affairs','title',q.data->>'topic',
        'summary',q.data->>'prompt','paragraphs',jsonb_build_array(q.data->>'explanation'),
        'action','Open the source and check the event date.',
        'source',q.data->>'source','eventDate',q.data->>'eventDate','verifiedAt',q.data->>'verifiedAt',
        'practice',jsonb_build_object('prompt',q.data->>'prompt','options',q.data->'options',
          'answer',q.data->'answer','explanation',q.data->>'explanation')) as data
      from learning_private.questions q where q.published and q.data->>'category'='Current affairs'
        and not exists(select 1 from jsonb_array_elements(existing_topics) k where k->>'category'='Current affairs')
        and q.data->>'eventDate' between (edition_day-7)::text and edition_day::text
        and q.data->>'source' like 'https://%' and q.data ? 'verifiedAt'
        and not exists(select 1 from seen where seen.id='news-'||q.id)
      order by q.data->>'eventDate' desc,q.id limit 1
    ), combined as (
      select id,seq,data from choices union all select id,seq,data from verified_news
    )
    select jsonb_agg(data order by data->>'category',id) into selection
      from (select id,data from combined
        where topic_slots>0 or data->>'category'='Current affairs'
        order by (data->>'category'='Current affairs') desc,seq,md5(edition_day::text||id) limit greatest(1,topic_slots)) picked;
    if selection is not null then
      update learning_private.shared_editions set knowledge=existing_topics || selection where day=edition_day;
    end if;
  end if;

  select count(*) into available from learning_private.shared_words where day=edition_day;
  if available=0 then
    with picked as (
      select v.* from public.vocabulary v where v.published and
        not exists(select 1 from learning_private.shared_words s where s.word_id=v.id)
      order by v.created_at,v.id limit 10
    )
    insert into learning_private.shared_words(day,position,word_id,snapshot)
    select edition_day,row_number() over(order by created_at,id),id,
      jsonb_build_object('id',id,'en',en,'hi',hi,'example',example,'example_hi',example_hi,'level',level)
    from picked where (select count(*) from picked)=10;
  end if;
  return (select jsonb_build_object('quiz',coalesce(jsonb_array_length(quiz),0),
    'knowledge',coalesce(jsonb_array_length(knowledge),0),
    'words',(select count(*) from learning_private.shared_words where day=edition_day))
    from learning_private.shared_editions where day=edition_day);
end;
$$;

create or replace function public.record_gemini_call(feature_key text, model_key text, status_code integer,
  prompt_tokens integer, response_tokens integer, billed_tokens integer)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if feature_key not in ('practice-generator','editorial-ai','learning-tutor','weekly-review','speaking-coach','learning-planner')
    or model_key !~ '^gemini-[a-zA-Z0-9._-]{1,72}$' or status_code not between 0 and 599
    or least(prompt_tokens,response_tokens,billed_tokens)<0
    or greatest(prompt_tokens,response_tokens,billed_tokens)>10000000 then return; end if;
  insert into learning_private.gemini_usage values(learning_private.common_today(),feature_key,model_key,1,
    (status_code<200 or status_code>=300)::int,(status_code=429)::int,prompt_tokens,response_tokens,billed_tokens)
    on conflict(day,feature,model) do update set
      requests=gemini_usage.requests+1,errors=gemini_usage.errors+excluded.errors,
      throttled=gemini_usage.throttled+excluded.throttled,input_tokens=gemini_usage.input_tokens+excluded.input_tokens,
      output_tokens=gemini_usage.output_tokens+excluded.output_tokens,total_tokens=gemini_usage.total_tokens+excluded.total_tokens;
end;
$$;

update learning_private.generation_settings set run_time='00:00' where run_time='05:00';

-- Replace one-shot and three-retry cron gates with a persistent, bounded worker.
do $$
declare j record;
begin
  for j in select jobid from cron.job where jobname in ('brahmastra-current-refill','brahmastra-daily-edition-retry') loop
    perform cron.unschedule(j.jobid);
  end loop;
end;
$$;
select cron.schedule('brahmastra-practice-generation','* * * * *',$job$
  select net.http_post(
    url := (select rtrim(decrypted_secret,'/') from vault.decrypted_secrets
      where name='brahmastra_project_url' limit 1) || '/functions/v1/practice-generator',
    headers := jsonb_build_object('Content-Type','application/json','x-editorial-cron',
      (select decrypted_secret from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret' limit 1)),
    body := '{}'::jsonb, timeout_milliseconds := 60000
  ) where exists(select 1 from vault.decrypted_secrets where name='brahmastra_project_url')
    and exists(select 1 from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret');
$job$);
select cron.schedule('brahmastra-editorial','*/5 * * * *',$job$
  select net.http_post(
    url := (select rtrim(decrypted_secret,'/') from vault.decrypted_secrets
      where name='brahmastra_project_url' limit 1) || '/functions/v1/editorial-ai',
    headers := jsonb_build_object('Content-Type','application/json','x-editorial-cron',
      (select decrypted_secret from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret' limit 1)),
    body := '{}'::jsonb, timeout_milliseconds := 120000
  )
  where exists(select 1 from learning_private.generation_settings s where s.enabled
    and s.run_time <= (now() at time zone 'Asia/Kolkata')::time);
$job$);

commit;
