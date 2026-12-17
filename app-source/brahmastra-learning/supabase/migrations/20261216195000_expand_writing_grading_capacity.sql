begin;

create or replace function public.reserve_smart_gemini(pool_key text, account_key text, feature_key text,
 model_key text, input_estimate integer, priority_call boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare lim learning_private.smart_gemini_limits%rowtype; day_start timestamptz;
 used integer; recent integer; tokens bigint; allowed integer; call_id uuid;
 total_used integer; total_recent integer; total_tokens bigint; expanded_writing boolean; next_shared_slot timestamptz;
begin
 if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
 if account_key not in ('content','learning') or pool_key not in ('shared',account_key)
   or feature_key is null or length(feature_key)>80 or model_key !~ '^gemini-[a-zA-Z0-9._-]{1,72}$'
   or input_estimate is null or input_estimate not between 1 and 10000000
   or priority_call is null then raise exception 'Invalid admission request'; end if;
 select * into lim from learning_private.smart_gemini_limits where pool=pool_key for update;
 if not found then return jsonb_build_object('allowed',false,'reason','unconfigured'); end if;
 if lim.cooldown_until>now() then return jsonb_build_object('allowed',false,'reason','cooldown','retryAt',lim.cooldown_until); end if;
 day_start:=date_trunc('day',now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles';
 expanded_writing:=pool_key='shared' and account_key='learning' and priority_call
   and feature_key='application-writing' and model_key='gemini-3.1-flash-lite';
 select count(*),count(*) filter(where pool_key<>'shared' or c.feature<>'application-writing' or c.model<>'gemini-3.1-flash-lite')
   into total_used,used from learning_private.smart_gemini_calls c where c.pool=pool_key and c.started_at>=day_start;
 select count(*),coalesce(sum(greatest(c.estimated_input,coalesce(c.actual_input,0))),0),
   count(*) filter(where pool_key<>'shared' or c.feature<>'application-writing' or c.model<>'gemini-3.1-flash-lite'),
   coalesce(sum(greatest(c.estimated_input,coalesce(c.actual_input,0))) filter(
     where pool_key<>'shared' or c.feature<>'application-writing' or c.model<>'gemini-3.1-flash-lite'),0),
   min(c.started_at)+interval '60 seconds'
   into total_recent,total_tokens,recent,tokens,next_shared_slot
   from learning_private.smart_gemini_calls c where c.pool=pool_key and c.started_at>now()-interval '60 seconds';
 allowed:=greatest(1,floor(lim.rpd*0.8)::integer);
 if not priority_call then allowed:=greatest(0,allowed-ceil(allowed*lim.reserved_percent/100.0)::integer); end if;
 -- Shared ceilings leave headroom below the confirmed Writing model limits: 15 RPM, 500 RPD and 250K TPM.
 if (pool_key='shared' and total_used>=200) or (not expanded_writing and used>=allowed) then
   return jsonb_build_object('allowed',false,'reason','daily_budget',
     'retryAt',((day_start at time zone 'America/Los_Angeles')+interval '1 day') at time zone 'America/Los_Angeles');
 end if;
 if (pool_key='shared' and (total_recent>=12 or total_tokens+input_estimate>160000))
   or (not expanded_writing and (recent>=greatest(1,floor(lim.rpm*0.8)::integer) or tokens+input_estimate>floor(lim.tpm*0.8))) then
   return jsonb_build_object('allowed',false,'reason','minute_budget','retryAt',
     case when expanded_writing then coalesce(next_shared_slot,now()+interval '60 seconds') else now()+interval '60 seconds' end);
 end if;
 insert into learning_private.smart_gemini_calls(pool,account,feature,model,estimated_input,priority)
 values(pool_key,account_key,feature_key,model_key,input_estimate,priority_call) returning id into call_id;
 return jsonb_build_object('allowed',true,'id',call_id);
end $$;

create function public.claim_application_writing_batch(batch_limit integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  slots integer;
  jobs jsonb;
  clock_at timestamptz := clock_timestamp();
begin
  if batch_limit is null or batch_limit not between 1 and 5 then raise exception 'Invalid writing batch size'; end if;
  if not pg_try_advisory_xact_lock(hashtextextended('application-writing-worker',0)) then return '[]'::jsonb; end if;
  update learning_private.application_writing_jobs
    set status='failed',draft=null,lease_token=null,lease_until=null
    where status in ('queued','processing') and created_at<=clock_at-interval '7 days';
  update learning_private.application_writing_jobs
    set failures=failures+1,status=case when failures>=3 then 'failed' else 'queued' end,
      draft=case when failures>=3 then null else draft end,
      lease_token=null,lease_until=null,available_at=clock_at+interval '1 minute'
    where status='processing' and lease_until<=clock_at;
  if exists(select 1 from learning_private.application_writing_queue_state where singleton and resume_after>clock_at) then
    return '[]'::jsonb;
  end if;
  select least(batch_limit,5-count(*)) into slots
    from learning_private.application_writing_jobs where status='processing';
  if slots<=0 then return '[]'::jsonb; end if;
  with ready as (
    select id from learning_private.application_writing_jobs
      where status='queued' and available_at<=clock_at
      order by available_at,created_at,id limit slots for update skip locked
  ), claimed as (
    update learning_private.application_writing_jobs j
      set status='processing',lease_token=gen_random_uuid(),lease_until=clock_at+interval '2 minutes'
      from ready where j.id=ready.id returning j.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'lease',lease_token,'language',language,'level',level,'draft',draft)
    order by available_at,created_at,id),'[]'::jsonb) into jobs from claimed;
  return jobs;
end;
$$;

create or replace function public.claim_application_writing_job()
returns jsonb language sql security definer set search_path='' as $$
  select public.claim_application_writing_batch(1)->0;
$$;

revoke all on function public.claim_application_writing_batch(integer) from public,anon,authenticated;
grant execute on function public.claim_application_writing_batch(integer) to service_role;

create or replace function public.finish_application_writing_job(job_id uuid, claim_token uuid, outcome text,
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
    delay_until:=greatest(clock_timestamp()+interval '2 seconds',coalesce(retry_at,clock_timestamp()+interval '1 minute'));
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

select cron.schedule(jobname,'30 seconds',command)
from cron.job where jobname='brahmastra-application-writing';

commit;
