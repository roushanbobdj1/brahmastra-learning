begin;
-- Stop generation before dropping the queues. Historical migrations remain as audit history.
do $$ declare job_id bigint; begin
  for job_id in select jobid from cron.job where jobname in ('brahmastra-course-voice','brahmastra-practice-voice') loop
    perform cron.unschedule(job_id);
  end loop;
end $$;
drop trigger if exists practice_voice_enqueue on learning_private.practice_bank;
drop function if exists learning_private.enqueue_practice_voice();
drop function if exists learning_private.queue_practice_voice(jsonb,text);
drop function if exists public.claim_practice_voice_jobs(integer);
drop function if exists public.finish_practice_voice_job(text,boolean,text);
drop table if exists learning_private.practice_voice_jobs;
drop function if exists public.claim_course_voice_jobs(integer);
drop function if exists public.finish_course_voice_job(integer,text,boolean,text);
drop table if exists learning_private.course_voice_jobs;
drop table if exists learning_private.course_voice_control;
drop function if exists public.reserve_lesson_voice(text,uuid);
drop table if exists learning_private.lesson_voice_claims;
drop table if exists learning_private.lesson_voice_quota;
-- The second Gemini project is reserved. Existing usage history stays intact.
delete from learning_private.gemini_key_cooldowns where role='voice' or role like 'writing:voice:%';
alter table learning_private.gemini_key_cooldowns
  drop constraint if exists gemini_key_cooldowns_role_check,
  add constraint gemini_key_cooldowns_role_check check (
    role = 'question' or role ~ '^writing:question:gemini-[a-zA-Z0-9._-]{1,72}$'
  );
create or replace function public.pause_gemini_key(role_key text, retry_time timestamptz)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if retry_time is null or role_key is null or
    (role_key <> 'question' and role_key !~ '^writing:question:gemini-[a-zA-Z0-9._-]{1,72}$')
  then return; end if;
  insert into learning_private.gemini_key_cooldowns(role,retry_at)
  values(role_key,least(retry_time,now()+interval '1 hour'))
  on conflict(role) do update set retry_at=greatest(gemini_key_cooldowns.retry_at,excluded.retry_at);
end $$;
create or replace function public.record_gemini_call(feature_key text, model_key text, status_code integer,
  prompt_tokens integer, response_tokens integer, billed_tokens integer)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if feature_key not in ('practice-generator','editorial-ai','application-writing','learning-tutor','weekly-review','speaking-coach','learning-planner')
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
commit;
