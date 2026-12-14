begin;
create or replace function public.record_gemini_call(feature_key text, model_key text, status_code integer,
  prompt_tokens integer, response_tokens integer, billed_tokens integer)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if feature_key not in ('practice-generator','editorial-ai','lesson-voice','course-voice-warm','learning-tutor','weekly-review','speaking-coach','learning-planner')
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
