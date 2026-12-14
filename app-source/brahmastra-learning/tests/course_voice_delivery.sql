do $$
declare picked record;
begin
  if (select count(*) from learning_private.course_voice_jobs) <> 600 then
    raise exception 'Course voice manifest queue missing'; end if;
  if not exists(select 1 from cron.job where jobname='brahmastra-course-voice' and active
    and schedule='*/5 * * * *') then raise exception 'Course voice worker is not scheduled'; end if;
  if has_function_privilege('anon','public.claim_course_voice_jobs(integer)','EXECUTE')
     or has_function_privilege('authenticated','public.finish_course_voice_job(integer,text,boolean,text)','EXECUTE')
    then raise exception 'Voice queue exposed to clients'; end if;
  perform set_config('request.jwt.claim.role','service_role',true);
  select * into picked from public.claim_course_voice_jobs(1);
  if picked.clip_index is null then raise exception 'Course voice job not claimed'; end if;
  perform public.finish_course_voice_job(picked.clip_index,picked.voice,false,'gemini_429:60');
  if not exists(select 1 from learning_private.course_voice_jobs where clip_index=picked.clip_index
      and voice=picked.voice and status='pending' and attempts=0 and next_attempt_at>now())
    then raise exception 'Voice 429 was not retryable'; end if;
  if not exists(select 1 from learning_private.course_voice_control where paused_until>now())
    then raise exception 'Voice 429 did not pause worker'; end if;
end $$;
