begin;

-- Roles identify configured server secrets; no API key is ever stored in Postgres.
create table learning_private.gemini_key_cooldowns (
  role text primary key check (role in ('question', 'voice')),
  retry_at timestamptz not null
);
alter table learning_private.gemini_key_cooldowns enable row level security;

-- The edge client uses a public API schema; grant it access through this service-only RPC.
create or replace function public.gemini_cooldown_state(role_key text)
returns timestamptz language sql stable security definer set search_path=''
as $$ select retry_at from learning_private.gemini_key_cooldowns where role=role_key $$;
create or replace function public.pause_gemini_key(role_key text, retry_time timestamptz)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if role_key not in ('question', 'voice') or retry_time is null then return; end if;
  insert into learning_private.gemini_key_cooldowns(role,retry_at)
  values(role_key,least(retry_time,now()+interval '1 hour'))
  on conflict(role) do update set retry_at=greatest(gemini_key_cooldowns.retry_at,excluded.retry_at);
end $$;
revoke all on function public.gemini_cooldown_state(text), public.pause_gemini_key(text,timestamptz) from public, anon, authenticated;
grant execute on function public.gemini_cooldown_state(text), public.pause_gemini_key(text,timestamptz) to service_role;

create or replace function public.record_gemini_call(feature_key text, model_key text, status_code integer,
  prompt_tokens integer, response_tokens integer, billed_tokens integer)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if feature_key not in ('practice-generator','editorial-ai','lesson-voice','learning-tutor','weekly-review','speaking-coach','learning-planner')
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
