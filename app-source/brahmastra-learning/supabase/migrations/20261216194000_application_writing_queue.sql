begin;

create table learning_private.application_writing_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  language text not null check (language in ('en','hi')),
  level integer not null check (level between 1 and 50),
  draft text,
  status text not null default 'queued' check (status in ('queued','processing','graded','failed')),
  result jsonb,
  failures integer not null default 0,
  available_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  lease_token uuid,
  lease_until timestamptz,
  unique (user_id, request_id)
);
alter table learning_private.application_writing_jobs enable row level security;
revoke all on learning_private.application_writing_jobs from public, anon, authenticated;
create unique index application_writing_one_active on learning_private.application_writing_jobs(user_id,language)
  where status in ('queued','processing');
create index application_writing_job_status on learning_private.application_writing_jobs(user_id,language,level,created_at desc);
create index application_writing_queue_ready on learning_private.application_writing_jobs(available_at,created_at)
  where status='queued';
create index application_writing_queue_processing on learning_private.application_writing_jobs(lease_until)
  where status='processing';

create table learning_private.application_writing_queue_state (
  singleton boolean primary key check(singleton),
  resume_after timestamptz not null default '-infinity'
);
insert into learning_private.application_writing_queue_state(singleton) values(true);
alter table learning_private.application_writing_queue_state enable row level security;
revoke all on learning_private.application_writing_queue_state from public, anon, authenticated;

create function learning_private.application_writing_job_view(job learning_private.application_writing_jobs)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('id',job.id,'status',job.status,'result',job.result);
$$;
revoke all on function learning_private.application_writing_job_view(learning_private.application_writing_jobs)
  from public, anon, authenticated;

create function public.enqueue_application_writing(learner_id uuid, submission_id uuid, writing_language text, writing_level integer, writing_draft text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  job learning_private.application_writing_jobs;
  passed integer;
begin
  if learner_id is null or submission_id is null or writing_language is null or writing_language not in ('en','hi')
    or writing_level is null or writing_level not between 1 and 50
    or writing_draft is null or char_length(btrim(writing_draft)) not between 1 and 6000 then
    return jsonb_build_object('error','input');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('application-writing:' || learner_id,0));
  select * into job from learning_private.application_writing_jobs
    where user_id=learner_id and request_id=submission_id;
  if found then
    if job.language<>writing_language or job.level<>writing_level then
      return jsonb_build_object('error','input');
    end if;
    return learning_private.application_writing_job_view(job);
  end if;
  select * into job from learning_private.application_writing_jobs
    where user_id=learner_id and language=writing_language and status in ('queued','processing');
  if found then
    if job.level<>writing_level or job.draft is distinct from writing_draft then
      return jsonb_build_object('error','active');
    end if;
    return learning_private.application_writing_job_view(job);
  end if;
  select p.passed_levels into passed from public.application_writing_progress p
    where p.user_id=learner_id and p.language=writing_language;
  if writing_level>coalesce(passed,0)+1 then return jsonb_build_object('error','locked'); end if;
  insert into learning_private.application_writing_jobs(user_id,request_id,language,level,draft)
    values (learner_id,submission_id,writing_language,writing_level,writing_draft)
    returning * into job;
  return learning_private.application_writing_job_view(job);
end;
$$;

create function public.get_application_writing_job(writing_language text, writing_level integer)
returns jsonb language sql stable security definer set search_path='' as $$
  select learning_private.application_writing_job_view(j)
  from learning_private.application_writing_jobs j
  where j.user_id=(select auth.uid()) and j.language=writing_language and j.level=writing_level
  order by j.created_at desc,j.id desc limit 1;
$$;

create function public.claim_application_writing_job()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  job learning_private.application_writing_jobs;
  clock_at timestamptz := clock_timestamp();
begin
  if not pg_try_advisory_xact_lock(hashtextextended('application-writing-worker',0)) then return null; end if;
  update learning_private.application_writing_jobs
    set status='failed',draft=null,lease_token=null,lease_until=null
    where status in ('queued','processing') and created_at<=clock_at-interval '7 days';
  update learning_private.application_writing_jobs
    set failures=failures+1,status=case when failures>=3 then 'failed' else 'queued' end,
      draft=case when failures>=3 then null else draft end,
      lease_token=null,lease_until=null,available_at=clock_at+interval '1 minute'
    where status='processing' and lease_until<=clock_at;
  if exists(select 1 from learning_private.application_writing_jobs where status='processing')
    or exists(select 1 from learning_private.application_writing_queue_state where singleton and resume_after>clock_at) then
    return null;
  end if;
  select * into job from learning_private.application_writing_jobs
    where status='queued' and available_at<=clock_at
    order by available_at,created_at,id limit 1 for update skip locked;
  if not found then return null; end if;
  update learning_private.application_writing_jobs
    set status='processing',lease_token=gen_random_uuid(),lease_until=clock_at+interval '2 minutes'
    where id=job.id returning * into job;
  return jsonb_build_object('id',job.id,'lease',job.lease_token,'language',job.language,'level',job.level,'draft',job.draft);
end;
$$;

create function public.finish_application_writing_job(job_id uuid, claim_token uuid, outcome text,
  grading_result jsonb default null, retry_at timestamptz default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  job learning_private.application_writing_jobs;
  passed integer;
  score integer;
  delay_until timestamptz;
begin
  -- Use the same lock order as claim, including the shared pause row.
  perform pg_advisory_xact_lock(hashtextextended('application-writing-worker',0));
  select * into job from learning_private.application_writing_jobs
    where id=job_id and status='processing' and lease_token=claim_token and lease_until>clock_timestamp() for update;
  if not found then return false; end if;
  if outcome='throttled' then
    delay_until:=greatest(clock_timestamp()+interval '1 minute',retry_at);
    update learning_private.application_writing_queue_state set resume_after=greatest(resume_after,delay_until) where singleton;
    update learning_private.application_writing_jobs set status='queued',lease_token=null,lease_until=null where id=job.id;
  elsif outcome='retry' and job.failures<3 then
    delay_until:=greatest(clock_timestamp()+make_interval(secs=>60*(1<<job.failures)),retry_at);
    update learning_private.application_writing_jobs
      set status='queued',failures=failures+1,available_at=delay_until,lease_token=null,lease_until=null where id=job.id;
  elsif outcome in ('failed','retry') then
    update learning_private.application_writing_jobs
      set status='failed',failures=failures+case when outcome='retry' then 1 else 0 end,
        draft=null,lease_token=null,lease_until=null where id=job.id;
  elsif outcome='graded' then
    score:=(grading_result->>'score')::integer;
    if score is null or score not between 0 and 100 then raise exception 'Invalid grade'; end if;
    insert into public.application_writing_progress(user_id,language,passed_levels)
      values(job.user_id,job.language,case when score>=90 and job.level=1 then 1 else 0 end)
      on conflict(user_id,language) do update set passed_levels=case
        when score>=90 and application_writing_progress.passed_levels=job.level-1 then job.level
        else application_writing_progress.passed_levels end
      returning passed_levels into passed;
    update learning_private.application_writing_jobs
      set status='graded',draft=null,lease_token=null,lease_until=null,
        result=grading_result || jsonb_build_object('passedLevels',passed)
      where id=job.id;
  else
    raise exception 'Invalid job outcome';
  end if;
  return true;
end;
$$;

revoke all on function public.enqueue_application_writing(uuid,uuid,text,integer,text),
  public.claim_application_writing_job(),public.finish_application_writing_job(uuid,uuid,text,jsonb,timestamptz)
  from public,anon,authenticated;
grant execute on function public.enqueue_application_writing(uuid,uuid,text,integer,text),
  public.claim_application_writing_job(),public.finish_application_writing_job(uuid,uuid,text,jsonb,timestamptz)
  to service_role;
revoke all on function public.get_application_writing_job(text,integer) from public,anon;
grant execute on function public.get_application_writing_job(text,integer) to authenticated;

select cron.schedule('brahmastra-application-writing','* * * * *',$job$
  select net.http_post(
    url := (select rtrim(decrypted_secret,'/') from vault.decrypted_secrets
      where name='brahmastra_project_url' limit 1) || '/functions/v1/application-writing',
    headers := jsonb_build_object('Content-Type','application/json','x-editorial-cron',
      (select decrypted_secret from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret' limit 1)),
    body := '{}'::jsonb, timeout_milliseconds := 60000
  ) where exists(
    select 1 from learning_private.application_writing_jobs
    where status in ('queued','processing') and (
      created_at<=now()-interval '7 days' or (status='processing' and lease_until<=now())
      or (status='queued' and available_at<=now() and exists(
        select 1 from learning_private.application_writing_queue_state where singleton and resume_after<=now()
      ))
    )
  ) and exists(select 1 from vault.decrypted_secrets where name='brahmastra_project_url')
    and exists(select 1 from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret');
$job$);

commit;
