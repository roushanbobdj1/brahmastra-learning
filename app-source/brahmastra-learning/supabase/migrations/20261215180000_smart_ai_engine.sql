begin;
-- App-owned ceilings, not claims about Google's actual quotas. All calls share
-- the 'shared' pool until an operator explicitly confirms independent projects.
create table learning_private.smart_gemini_limits (
  pool text primary key check(pool in ('shared','content','learning')),
  rpm integer not null check(rpm between 1 and 10000),
  rpd integer not null check(rpd between 1 and 1000000),
  tpm integer not null check(tpm between 1000 and 100000000),
  reserved_percent integer not null default 25 check(reserved_percent between 0 and 80),
  cooldown_until timestamptz not null default '-infinity'
);
insert into learning_private.smart_gemini_limits(pool,rpm,rpd,tpm) values
 ('shared',2,25,30000),('content',2,25,30000),('learning',2,25,30000);
alter table learning_private.smart_gemini_limits enable row level security;
create table learning_private.smart_gemini_calls (
  id uuid primary key default gen_random_uuid(),
  pool text not null references learning_private.smart_gemini_limits(pool),
  account text not null check(account in ('content','learning')),
  feature text not null, model text not null, started_at timestamptz not null default now(),
  estimated_input integer not null check(estimated_input>0), actual_input integer,
  priority boolean not null, status integer, finished_at timestamptz
);
alter table learning_private.smart_gemini_calls enable row level security;
create index smart_gemini_calls_window on learning_private.smart_gemini_calls(pool,started_at);

create function public.reserve_smart_gemini(pool_key text, account_key text, feature_key text,
 model_key text, input_estimate integer, priority_call boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare lim learning_private.smart_gemini_limits%rowtype; day_start timestamptz;
 used integer; recent integer; tokens bigint; allowed integer; call_id uuid;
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
 select count(*) into used from learning_private.smart_gemini_calls where pool=pool_key and started_at>=day_start;
 select count(*),coalesce(sum(greatest(estimated_input,coalesce(actual_input,0))),0) into recent,tokens
   from learning_private.smart_gemini_calls where pool=pool_key and started_at>now()-interval '60 seconds';
 allowed:=greatest(1,floor(lim.rpd*0.8)::integer);
 if not priority_call then allowed:=greatest(0,allowed-ceil(allowed*lim.reserved_percent/100.0)::integer); end if;
 if used>=allowed then return jsonb_build_object('allowed',false,'reason','daily_budget',
   'retryAt',((day_start at time zone 'America/Los_Angeles')+interval '1 day') at time zone 'America/Los_Angeles'); end if;
 if recent>=greatest(1,floor(lim.rpm*0.8)::integer) or tokens+input_estimate>floor(lim.tpm*0.8) then
   return jsonb_build_object('allowed',false,'reason','minute_budget','retryAt',now()+interval '60 seconds'); end if;
 insert into learning_private.smart_gemini_calls(pool,account,feature,model,estimated_input,priority)
 values(pool_key,account_key,feature_key,model_key,input_estimate,priority_call) returning id into call_id;
 return jsonb_build_object('allowed',true,'id',call_id);
end $$;

create function public.finish_smart_gemini(call_key uuid, status_code integer, input_tokens integer, retry_seconds integer)
returns void language plpgsql security definer set search_path='' as $$
declare p text;
begin
 if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
 if status_code not between 0 and 599 or input_tokens not between 0 and 10000000 then raise exception 'Invalid call result'; end if;
 update learning_private.smart_gemini_calls set status=status_code,actual_input=input_tokens,finished_at=now()
 where id=call_key and finished_at is null returning pool into p;
 if found and status_code=429 then
   update learning_private.smart_gemini_limits set cooldown_until=greatest(cooldown_until,
     now()+make_interval(secs=>greatest(60,least(86400,coalesce(retry_seconds,900)))))
   where pool=p;
 end if;
end $$;

-- Demand is measured from the SAME eligibility function used by learners.
-- A claim is an attempt, not a promise to publish; abandoned claims expire.
create table learning_private.smart_practice_jobs (
 id uuid primary key default gen_random_uuid(), day date not null,
 step integer not null check(step between 1 and 150), language text not null check(language in ('en','hi')),
 requested integer not null check(requested between 1 and 10), minimum_mcq integer not null check(minimum_mcq between 0 and 10),
 status text not null default 'working' check(status in ('working','pending_review','reviewing','done','partial','failed')),
 drafts jsonb, review_attempts integer not null default 0, review_after timestamptz,
 accepted integer not null default 0, started_at timestamptz not null default now(), finished_at timestamptz,
 error_code text
);
alter table learning_private.smart_practice_jobs enable row level security;
create index smart_practice_jobs_day on learning_private.smart_practice_jobs(day,step,language);
create table learning_private.smart_practice_settings (
 id boolean primary key default true check(id), enabled boolean not null default false,
 daily_budget integer not null default 200 check(daily_budget between 0 and 200),
 target integer not null default 100 check(target between 60 and 200)
);
insert into learning_private.smart_practice_settings default values;
alter table learning_private.smart_practice_settings enable row level security;

create function public.claim_smart_practice()
returns jsonb language plpgsql security definer set search_path='' as $$
declare d date:=learning_private.common_today(); settings learning_private.smart_practice_settings%rowtype;
 remaining integer; chosen record; job learning_private.smart_practice_jobs%rowtype;
begin
 if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
 select * into settings from learning_private.smart_practice_settings where id for update;
 if not settings.enabled then return null; end if;
 update learning_private.smart_practice_jobs set status='failed',finished_at=now(),error_code='expired_claim'
 where status='working' and started_at<now()-interval '5 minutes';
 update learning_private.smart_practice_jobs set status=case when review_attempts>=3 then 'failed' else 'pending_review' end, review_after=now()+interval '1 minute',error_code='expired_review'
 where status='reviewing' and review_after<now()-interval '5 minutes';
 update learning_private.smart_practice_jobs set status='failed',drafts=null,finished_at=now(),error_code='review_expired' where status='pending_review' and day<d-1;
 -- One worker at a time; no parallel generation/review stampede.
 if exists(select 1 from learning_private.smart_practice_jobs where status in ('working','reviewing')) then return null; end if;
 select * into job from learning_private.smart_practice_jobs where status='pending_review' and review_after<=now() and review_attempts<3 order by review_after limit 1 for update;
 if found then
  update learning_private.smart_practice_jobs set status='reviewing',review_attempts=review_attempts+1,review_after=now() where id=job.id returning * into job;
  return jsonb_build_object('phase','review','id',job.id,'day',job.day,'step',job.step,'language',job.language,'needed',job.requested,'minimumMcq',job.minimum_mcq,'dayLimit',learning_private.practice_day_limit(job.step),'level',learning_private.level_for_step(job.step),'drafts',job.drafts,'examples',(select coalesce(jsonb_agg(q.prompt),'[]'::jsonb) from (select question->>'prompt' prompt from learning_private.practice_candidates(job.step,job.language) limit 32) q));
 end if;
 if exists(select 1 from learning_private.smart_practice_jobs where status='pending_review') then return null; end if;
 select settings.daily_budget-coalesce(sum(requested),0) into remaining
 from learning_private.smart_practice_jobs where day=d;
 if remaining<=0 then return null; end if;
 with active as (
   select p.current_step,lp.language,count(*)::int learners
   from learning_private.practice_progress p join public.learning_plans lp on lp.user_id=p.user_id
   where p.placed and p.current_step<=150 and (p.updated_at>=now()-interval '14 days'
     or exists(select 1 from learning_private.practice_attempts a where a.user_id=p.user_id and a.created_at>=now()-interval '14 days'))
   group by p.current_step,lp.language
 ), cells as (
   select s.step,l.lang,sum(a.learners)::int learners
   from active a cross join lateral (values(a.current_step),(least(150,a.current_step+1))) s(step)
   cross join (values('en'),('hi')) l(lang)
   where (a.language=l.lang or a.language='both') and not(s.step=1 and l.lang='hi')
   group by s.step,l.lang
 ), inventory as (
   select c.*, counts.total,counts.mcq
   from cells c cross join lateral (
     select count(distinct learning_private.question_fingerprint(question->>'prompt'))::int total,
       count(distinct learning_private.question_fingerprint(question->>'prompt')) filter(where question->>'type'='mcq')::int mcq
     from learning_private.practice_candidates(c.step,c.lang)
   ) counts
   where not exists(select 1 from learning_private.smart_practice_jobs j
     where j.day=d and j.step=c.step and j.language=c.lang and j.started_at>now()-interval '30 minutes')
   and (select count(*) from learning_private.smart_practice_jobs j where j.day=d and j.step=c.step and j.language=c.lang)<3
 )
 select * into chosen from inventory where total<settings.target or mcq<30
 order by (total<60) desc,(mcq<30) desc,learners desc,total,step,lang limit 1;
 if not found then return null; end if;
 insert into learning_private.smart_practice_jobs(day,step,language,requested,minimum_mcq)
 values(d,chosen.step,chosen.lang,least(10,remaining,greatest(settings.target-chosen.total,30-chosen.mcq)),
  least(10,remaining,greatest(0,30-chosen.mcq))) returning * into job;
 return jsonb_build_object('phase','generate','id',job.id,'day',d,'step',job.step,'language',job.language,'needed',job.requested,
 'minimumMcq',job.minimum_mcq,'dayLimit',learning_private.practice_day_limit(job.step),'level',learning_private.level_for_step(job.step),
 'examples',(select coalesce(jsonb_agg(q.prompt),'[]'::jsonb) from (
   select question->>'prompt' prompt from learning_private.practice_candidates(job.step,job.language) limit 32) q));
end $$;

create function public.stage_smart_practice(job_key uuid, candidates jsonb, failure_code text default null)
returns void language plpgsql security definer set search_path='' as $$
declare job learning_private.smart_practice_jobs%rowtype;
begin
 if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
 select * into job from learning_private.smart_practice_jobs where id=job_key for update;
 if not found or job.status not in ('working','reviewing') then return; end if;
 if job.status='working' and jsonb_typeof(candidates)='array' and jsonb_array_length(candidates) between 1 and job.requested and pg_column_size(candidates)<150000 then
  update learning_private.smart_practice_jobs set status='pending_review',drafts=candidates,review_after=now()+interval '70 seconds',error_code=null where id=job.id;
 elsif job.status='reviewing' and job.review_attempts<3 then
  update learning_private.smart_practice_jobs set status='pending_review',review_after=now()+interval '15 minutes',error_code=left(failure_code,120) where id=job.id;
 else
  update learning_private.smart_practice_jobs set status='failed',drafts=null,finished_at=now(),error_code=left(failure_code,120) where id=job.id;
 end if;
end $$;
revoke all on function public.stage_smart_practice(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.stage_smart_practice(uuid,jsonb,text) to service_role;

-- Only reviewed drafts reach the bank. The service-only worker passes the
-- subset approved by the independent review call. Structural checks repeat here.
create function public.finish_smart_practice(job_key uuid, drafts jsonb, failure_code text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare job learning_private.smart_practice_jobs%rowtype; item jsonb; q jsonb; sol jsonb;
 typ text; prompt text; opts jsonb; answer_idx integer; answer_text text; n integer; accepted integer:=0; day_no integer;
begin
 if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
 select * into job from learning_private.smart_practice_jobs where id=job_key for update;
 if not found or job.status<>'reviewing' then return jsonb_build_object('accepted',0,'status','not_claimed'); end if;
 if jsonb_typeof(drafts) is distinct from 'array' or jsonb_array_length(drafts)>job.requested then raise exception 'Invalid draft batch'; end if;
 perform pg_advisory_xact_lock(584912);
 for item in select value from jsonb_array_elements(drafts) loop
   if not (job.drafts @> jsonb_build_array(item)) then continue; end if;
   typ:=item->>'type'; prompt:=trim(item->>'prompt');
   if coalesce(item->>'language','')<>job.language or coalesce(item->>'curriculum_day','') !~ '^[0-9]{1,2}$'
      or coalesce(typ,'') not in ('mcq','fill','meaning','translation','arrangement','matching')
      or (job.step<=2 and typ<>'mcq')
      or coalesce(length(prompt),0) not between 10 and 500 or length(coalesce(item->>'skill','')) not between 3 and 120
      or length(coalesce(item->>'explanation','')) not between 25 and 1500
      or length(coalesce(item->>'revision','')) not between 10 and 600
      or (job.language='hi' and prompt !~ '[ऀ-ॿ]') then continue; end if;
   day_no:=(item->>'curriculum_day')::integer;
   if day_no not between 1 and learning_private.practice_day_limit(job.step)
      or learning_private.known_question(prompt) then continue; end if;
   q:=jsonb_build_object('type',typ,'language',job.language,'prompt',prompt,'skill',item->>'skill',
     'curriculum_day',day_no,'policy_version',2,'explanation',item->>'explanation','revision',item->>'revision',
     'reviewed',true,'review_method','independent_ai_v2');
   if typ in ('mcq','fill','meaning','translation') then
     opts:=item->'options';
     if jsonb_typeof(opts) is distinct from 'array' then continue; end if;
     if jsonb_array_length(opts)<>4 or coalesce(item->>'answer','') !~ '^[0-3]$' then continue; end if;
     if exists(select 1 from jsonb_array_elements(opts) v where jsonb_typeof(v)<>'string' or length(trim(v#>>'{}')) not between 1 and 300)
        or (select count(distinct lower(trim(v))) from jsonb_array_elements_text(opts) v)<>4 then continue; end if;
     answer_idx:=(item->>'answer')::integer; answer_text:=opts->>answer_idx;
     q:=q||jsonb_build_object('options',opts);
     sol:=jsonb_build_object('type',typ,'value',answer_text,'variants',jsonb_build_array(answer_text));
     if learning_private.practice_translation_requires_hindi_typing(q,sol) then continue; end if;
   elsif typ='arrangement' then
     opts:=item->'sequence';
     if jsonb_typeof(opts) is distinct from 'array' then continue; end if;
     if jsonb_array_length(opts) not between 3 and 12 or exists(select 1 from jsonb_array_elements(opts) v
       where jsonb_typeof(v)<>'string' or length(trim(v#>>'{}')) not between 1 and 100) then continue; end if;
     q:=q||jsonb_build_object('tiles',opts); sol:=jsonb_build_object('type',typ,'value',opts);
   else
     opts:=item->'pairs';
     if jsonb_typeof(opts) is distinct from 'array' then continue; end if;
     n:=jsonb_array_length(opts);
     if n not between 3 and 5 or exists(select 1 from jsonb_array_elements(opts) v
       where jsonb_typeof(v->'left') is distinct from 'string' or jsonb_typeof(v->'right') is distinct from 'string'
       or length(trim(v->>'left')) not between 1 and 100 or length(trim(v->>'right')) not between 1 and 100)
       or (select count(distinct lower(trim(v->>'left'))) from jsonb_array_elements(opts) v)<>n
       or (select count(distinct lower(trim(v->>'right'))) from jsonb_array_elements(opts) v)<>n then continue; end if;
     q:=q||jsonb_build_object('left',(select jsonb_agg(v->>'left') from jsonb_array_elements(opts) v),
        'right',(select jsonb_agg(v->>'right') from jsonb_array_elements(opts) v));
     sol:=jsonb_build_object('type',typ,'value',(select jsonb_object_agg(v->>'left',v->>'right') from jsonb_array_elements(opts) v));
   end if;
   insert into learning_private.practice_bank(id,step_number,language,question,solution,source)
   values('smart-'||job.id||'-'||md5(prompt),job.step,job.language,q,sol,'gemini') on conflict do nothing;
   if found then accepted:=accepted+1; end if;
 end loop;
 update learning_private.smart_practice_jobs set accepted=finish_smart_practice.accepted,
 status=case when finish_smart_practice.accepted=requested then 'done' when finish_smart_practice.accepted>0 then 'partial' else 'failed' end,
 finished_at=now(),drafts=null,error_code=left(failure_code,120) where id=job.id;
 return jsonb_build_object('accepted',accepted);
end $$;

-- Admin control does not disclose key values, account identities or learner data.
create function public.admin_smart_ai_state()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform learning_private.require_editor();
 return jsonb_build_object('settings',(select to_jsonb(s)-'id' from learning_private.smart_practice_settings s where id),
 'pools',(select coalesce(jsonb_agg(to_jsonb(l)||jsonb_build_object('used',
   (select count(*) from learning_private.smart_gemini_calls c where c.pool=l.pool and c.started_at>=
    (date_trunc('day',now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles')),
   'throttled',(select count(*) from learning_private.smart_gemini_calls c where c.pool=l.pool and c.status=429 and c.started_at>=now()-interval '24 hours'))
   order by l.pool),'[]'::jsonb) from learning_private.smart_gemini_limits l),
 'today',(select jsonb_build_object('jobs',count(*),'requested',coalesce(sum(requested),0),'accepted',coalesce(sum(accepted),0),
 'failed',count(*) filter(where status='failed')) from learning_private.smart_practice_jobs where day=learning_private.common_today()),
 'recent',(select coalesce(jsonb_agg((to_jsonb(j)-'drafts') order by j.started_at desc),'[]'::jsonb)
   from (select * from learning_private.smart_practice_jobs order by started_at desc limit 20) j));
end $$;
create function public.admin_smart_ai_settings(active boolean, daily_max integer, inventory_target integer)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform learning_private.require_editor();
 update learning_private.smart_practice_settings set enabled=active,daily_budget=daily_max,target=inventory_target where id;
end $$;
create function public.admin_smart_ai_limits(pool_key text, rpm_limit integer,rpd_limit integer,tpm_limit integer)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform learning_private.require_editor();
 update learning_private.smart_gemini_limits set rpm=rpm_limit,rpd=rpd_limit,tpm=tpm_limit where pool=pool_key;
 if not found then raise exception 'Unknown quota pool'; end if;
end $$;
revoke all on function public.reserve_smart_gemini(text,text,text,text,integer,boolean),public.finish_smart_gemini(uuid,integer,integer,integer),
 public.claim_smart_practice(),public.finish_smart_practice(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.reserve_smart_gemini(text,text,text,text,integer,boolean),public.finish_smart_gemini(uuid,integer,integer,integer),
 public.claim_smart_practice(),public.finish_smart_practice(uuid,jsonb,text) to service_role;
revoke all on function public.admin_smart_ai_state(),public.admin_smart_ai_settings(boolean,integer,integer),
 public.admin_smart_ai_limits(text,integer,integer,integer) from public,anon;
grant execute on function public.admin_smart_ai_state(),public.admin_smart_ai_settings(boolean,integer,integer),
 public.admin_smart_ai_limits(text,integer,integer,integer) to authenticated;
commit;
