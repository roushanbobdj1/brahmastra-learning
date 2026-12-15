begin;
create or replace function public.finish_smart_practice(job_key uuid, drafts jsonb, failure_code text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare job learning_private.smart_practice_jobs%rowtype; item jsonb; q jsonb; sol jsonb;
 typ text; prompt text; opts jsonb; answer_idx integer; answer_text text; n integer; accepted_count integer:=0; day_no integer;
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
   if found then accepted_count:=accepted_count+1; end if;
 end loop;
 update learning_private.smart_practice_jobs set accepted=accepted_count,
 status=case when accepted_count=requested then 'done' when accepted_count>0 then 'partial' else 'failed' end,
 finished_at=now(),drafts=null,error_code=left(failure_code,120) where id=job.id;
 return jsonb_build_object('accepted',accepted_count);
end $$;


commit;
