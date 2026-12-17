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
 if (pool_key='shared' and total_used>=300) or (not expanded_writing and used>=allowed) then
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

commit;
