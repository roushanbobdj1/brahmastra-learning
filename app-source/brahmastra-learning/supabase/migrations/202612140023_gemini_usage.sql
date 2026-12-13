begin;
create table learning_private.gemini_usage (
  day date not null,
  feature text not null,
  model text not null,
  requests bigint not null,
  errors bigint not null,
  throttled bigint not null,
  input_tokens bigint not null,
  output_tokens bigint not null,
  total_tokens bigint not null,
  primary key(day,feature,model)
);
alter table learning_private.gemini_usage enable row level security;

create function public.record_gemini_call(feature_key text, model_key text, status_code integer,
  prompt_tokens integer, response_tokens integer, billed_tokens integer)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if feature_key not in ('editorial-ai','learning-tutor','weekly-review','speaking-coach','learning-planner')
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

create function public.admin_gemini_usage()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
begin
  perform learning_private.require_editor();
  return (select coalesce(jsonb_agg(to_jsonb(t) order by t.feature,t.model),'[]') from (
    select feature,model,sum(requests) requests,sum(errors) errors,sum(throttled) throttled,
      sum(input_tokens) input_tokens,sum(output_tokens) output_tokens,sum(total_tokens) total_tokens
    from learning_private.gemini_usage where day>=learning_private.common_today()-6 group by feature,model
  ) t);
end;
$$;

revoke execute on function public.record_gemini_call(text,text,integer,integer,integer,integer),public.admin_gemini_usage()
  from public,anon,authenticated;
grant execute on function public.record_gemini_call(text,text,integer,integer,integer,integer) to service_role;
grant execute on function public.admin_gemini_usage() to authenticated;
commit;
