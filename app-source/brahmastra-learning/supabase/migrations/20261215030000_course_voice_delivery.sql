begin;
-- Restore the course-audio queue to source control. Existing jobs and files remain intact.
create table if not exists learning_private.course_voice_control (
  singleton boolean primary key default true check (singleton),
  paused_until timestamptz not null default now()
);
alter table learning_private.course_voice_control enable row level security;
insert into learning_private.course_voice_control(singleton) values(true) on conflict do nothing;

create table if not exists learning_private.course_voice_jobs (
  clip_index integer not null check (clip_index between 0 and 299),
  voice text not null check (voice in ('Kore','Puck')),
  status text not null default 'pending' check (status in ('pending','processing','done','failed')),
  attempts integer not null default 0 check (attempts between 0 and 5),
  next_attempt_at timestamptz not null default now(),
  claimed_at timestamptz,
  completed_at timestamptz,
  error_code text,
  primary key(clip_index,voice)
);
alter table learning_private.course_voice_jobs enable row level security;
insert into learning_private.course_voice_jobs(clip_index,voice)
  select i,voice from generate_series(0,299) i cross join (values('Kore'),('Puck')) v(voice)
  on conflict do nothing;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('course-voice','course-voice',true,5242880,array['audio/wav'])
  on conflict(id) do nothing;

create or replace function public.claim_course_voice_jobs(batch_size integer)
returns table(clip_index integer,voice text)
language sql security definer set search_path='' as $$
  with picked as (
    select job.clip_index,job.voice
    from learning_private.course_voice_jobs job
    where auth.role()='service_role'
      and exists(select 1 from learning_private.course_voice_control control
        where control.singleton and control.paused_until<=now())
      and job.attempts<5 and job.next_attempt_at<=now()
      and (job.status='pending' or (job.status='processing' and job.claimed_at<now()-interval '3 minutes'))
    order by job.clip_index,job.voice for update skip locked
    limit least(greatest(coalesce(batch_size,1),1),12)
  )
  update learning_private.course_voice_jobs job
    set status='processing',attempts=job.attempts+1,claimed_at=now()
  from picked where job.clip_index=picked.clip_index and job.voice=picked.voice
  returning job.clip_index,job.voice;
$$;

create or replace function public.finish_course_voice_job(job_index integer,job_voice text,succeeded boolean,failure_code text default null)
returns void language plpgsql security definer set search_path='' as $$
declare quota_wait integer := case when failure_code ~ '^gemini_429:[0-9]{1,5}$'
  then least(greatest(split_part(failure_code,':',2)::integer,60),86400) else 0 end;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
  update learning_private.course_voice_jobs job
  set status=case when succeeded then 'done' when quota_wait>0 then 'pending'
      when job.attempts>=5 then 'failed' else 'pending' end,
    attempts=case when quota_wait>0 then greatest(0,job.attempts-1) else job.attempts end,
    completed_at=case when succeeded then now() else null end,
    next_attempt_at=case when succeeded then now()
      when quota_wait>0 then now()+make_interval(secs=>quota_wait)
      else now()+make_interval(secs=>least(300,20*job.attempts)) end,
    error_code=case when succeeded then null else left(coalesce(failure_code,'unknown'),80) end
  where job.clip_index=job_index and job.voice=job_voice and job.status='processing';
  if quota_wait>0 then
    update learning_private.course_voice_control
      set paused_until=greatest(paused_until,now()+make_interval(secs=>quota_wait))
      where singleton;
  end if;
end;
$$;
revoke all on function public.claim_course_voice_jobs(integer),
  public.finish_course_voice_job(integer,text,boolean,text) from public,anon,authenticated;
grant execute on function public.claim_course_voice_jobs(integer),
  public.finish_course_voice_job(integer,text,boolean,text) to service_role;

-- The earlier pause was recorded against the old single-key setup. Let the
-- worker probe the new voice route once; another 429 immediately pauses again.
update learning_private.course_voice_control set paused_until=now() where singleton and paused_until>now();
update learning_private.course_voice_jobs set next_attempt_at=now()
  where status='pending' and error_code like 'gemini_429%';

select cron.schedule('brahmastra-course-voice','*/5 * * * *',$job$
  select net.http_post(
    url := (select rtrim(decrypted_secret,'/') from vault.decrypted_secrets
      where name='brahmastra_project_url' limit 1) || '/functions/v1/course-voice-warm',
    headers := jsonb_build_object('Content-Type','application/json','x-editorial-cron',
      (select decrypted_secret from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret' limit 1)),
    body := '{}'::jsonb, timeout_milliseconds := 120000
  )
  where exists(select 1 from learning_private.course_voice_control where singleton and paused_until<=now())
    and exists(select 1 from learning_private.course_voice_jobs
      where attempts<5 and next_attempt_at<=now()
        and (status='pending' or (status='processing' and claimed_at<now()-interval '3 minutes')))
    and exists(select 1 from vault.decrypted_secrets where name='brahmastra_project_url')
    and exists(select 1 from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret');
$job$);
commit;
