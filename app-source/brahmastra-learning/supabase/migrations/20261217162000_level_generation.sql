begin;
-- Worker API. All writes are restricted to the service role. Generation is
-- paused by default; no schedule is installed as part of this draft.
create function public.set_level_generation(active boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 update learning_private.level_path_settings set generation_enabled=active where singleton;
end$$;

create function public.claim_level_generation()
returns jsonb language plpgsql security definer set search_path='' as $$
declare j learning_private.level_generation_jobs; target record; desired integer; highest integer; n integer; phase text;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 perform pg_advisory_xact_lock(502);
 if not (select generation_enabled from learning_private.level_path_settings where singleton) then return null; end if;
 -- Recover crashed workers. A staged draft survives quota errors.
 update learning_private.level_generation_jobs set status=case when drafts is not null then 'review' else 'failed' end,
  error_code='lease_expired',retry_at=now() where status in ('working','reviewing') and started_at<now()-interval '10 minutes';
 if exists(select 1 from learning_private.level_generation_jobs where status in ('working','reviewing')) then return null; end if;
 if exists(select 1 from learning_private.level_generation_jobs where status='quota_wait' and retry_at>now()) then return null; end if;
 select * into j from learning_private.level_generation_jobs where status in ('review','quota_wait') and retry_at<=now()
  order by retry_at,id limit 1 for update;
 if found then
  phase:=case when j.drafts is null then 'generate' else 'review' end;
  update learning_private.level_generation_jobs set status=case when phase='review' then 'reviewing' else 'working' end,started_at=now() where id=j.id returning * into j;
 else
  -- Seed the initial 500 first. Once all are ready, prepare a five-level buffer.
  if (select count(*) from learning_private.level_catalog where level_number<=500 and ready)=500 then
   select greatest(501,coalesce(max(current_level),501))+5 into desired from learning_private.level_progress;
   select max(level_number) into highest from learning_private.level_catalog;
   if highest<desired then
    for n in highest+1..desired loop perform public.create_master_plus_level(); end loop;
   end if;
  end if;
  select c.level_number,k.language,m.format,greatest(1,2*m.qty-coalesce(counts.n,0)) deficit into target
  from learning_private.level_catalog c cross join (values('en'),('hi')) k(language)
  cross join learning_private.level_mix() m
  left join lateral (select count(*) n from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
    where a.level_number=c.level_number and a.language=k.language and b.reviewed and b.question->>'format'=m.format) counts on true
  where not c.ready and c.curriculum ? 'en' and c.curriculum ? 'hi' and (coalesce(counts.n,0)<2*m.qty or (m.format='mcq' and exists(
    select 1 from learning_private.level_catalog scope where scope.level_number between (c.curriculum->>'reviewFrom')::int and c.level_number
    and not exists(select 1 from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
     where a.level_number=c.level_number and a.language=k.language and b.reviewed and b.question->>'skill'=scope.curriculum->k.language->>'topic'))))
   and not exists(select 1 from learning_private.level_generation_jobs old where old.level_number=c.level_number and old.language=k.language
    and old.format=m.format and old.status='failed' and old.retry_at>now())
  order by c.level_number,k.language,m.format limit 1;
  if not found then return null; end if;
  insert into learning_private.level_generation_jobs(level_number,language,format,requested)
   values(target.level_number,target.language,target.format,least(target.deficit,8)) returning * into j;
  phase:='generate';
 end if;
 return jsonb_build_object('id',j.id,'phase',phase,'level',j.level_number,'language',j.language,'format',j.format,'needed',j.requested,'drafts',j.drafts,
  'curriculum',(select curriculum from learning_private.level_catalog where level_number=j.level_number),
  'assessment',(select assessment from learning_private.level_catalog where level_number=j.level_number),
  'preferredSkill',(select c.curriculum->j.language->>'topic' from learning_private.level_catalog c
   where c.level_number between (select (curriculum->>'reviewFrom')::int from learning_private.level_catalog where level_number=j.level_number) and j.level_number
   order by (select count(*) from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
    where a.level_number=j.level_number and a.language=j.language and b.reviewed and b.question->>'skill'=c.curriculum->j.language->>'topic'),c.level_number limit 1),
  'scope',(select coalesce(jsonb_agg(distinct c.curriculum->j.language),'[]'::jsonb) from learning_private.level_catalog c
   where c.level_number between (select (curriculum->>'reviewFrom')::int from learning_private.level_catalog where level_number=j.level_number) and j.level_number),
  'examples',(select coalesce(jsonb_agg(x),'[]'::jsonb) from (
   select b.question->>'prompt' prompt,b.semantic_key,b.question->>'skill' skill from learning_private.level_questions a
   join learning_private.level_question_bank b on b.id=a.question_id where a.language=j.language and a.level_number between greatest(1,j.level_number-15) and j.level_number+2
   and b.reviewed and b.question->>'format'=j.format order by abs(a.level_number-j.level_number),a.position limit 50) x));
end$$;

create function public.stage_level_generation(job_key uuid, candidates jsonb, failure text default null, retry_seconds int default 0)
returns void language plpgsql security definer set search_path='' as $$
declare j learning_private.level_generation_jobs;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 select * into j from learning_private.level_generation_jobs where id=job_key for update;
 if not found or j.status not in ('working','reviewing') then return; end if;
 if failure is not null then
  update learning_private.level_generation_jobs set status=case when retry_seconds>0 then 'quota_wait' else 'failed' end,
   retry_at=now()+make_interval(secs=>greatest(60,least(86400,retry_seconds))),error_code=left(failure,100) where id=j.id;
  return;
 end if;
 if j.status<>'working' or jsonb_typeof(candidates) is distinct from 'array' or jsonb_array_length(candidates)>j.requested then raise exception 'Invalid draft batch'; end if;
 update learning_private.level_generation_jobs set status='review',drafts=candidates,generated=jsonb_array_length(candidates),retry_at=now() where id=j.id;
end$$;

-- The reviewer must return a verdict per draft. No reviewer may change the
-- generated answer silently: rejected drafts get counted and retried later.
create function public.finish_level_generation(job_key uuid, verdicts jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j learning_private.level_generation_jobs; d jsonb; v jsonb; q jsonb; s jsonb; idx int; key text; new_id text; saved int:=0; rejected_count int:=0; pos int;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 perform pg_advisory_xact_lock(502);
 if not (select generation_enabled from learning_private.level_path_settings where singleton) then return jsonb_build_object('status','paused'); end if;
 select * into j from learning_private.level_generation_jobs where level_generation_jobs.id=job_key for update;
 if not found or j.status<>'reviewing' then return jsonb_build_object('status','not_claimed'); end if;
 if jsonb_typeof(verdicts) is distinct from 'array' then raise exception 'Invalid review'; end if;
 select coalesce(max(position),0) into pos from learning_private.level_questions where level_number=j.level_number and language=j.language;
 for d,idx in select value,(ordinality-1)::int from jsonb_array_elements(j.drafts) with ordinality loop
  select x into v from jsonb_array_elements(verdicts) x where x->>'index'=idx::text limit 1;
  q:=d->'question'; s:=d->'solution'; key:=lower(trim(coalesce(v->>'semanticKey','')));
  if v is null or v->'approved' is distinct from 'true'::jsonb or length(key) not between 15 and 280
   or q->>'language' is distinct from j.language or q->>'format' is distinct from j.format
   or not coalesce(learning_private.level_question_valid(q,s),false)
   or not exists(select 1 from learning_private.level_catalog l
    where l.level_number between (select (curriculum->>'reviewFrom')::int from learning_private.level_catalog where level_number=j.level_number) and j.level_number
      and l.curriculum->j.language->>'topic'=q->>'skill') then rejected_count:=rejected_count+1; continue; end if;
  new_id:='level-'||j.id||'-'||idx;
  insert into learning_private.level_question_bank(id,language,question,solution,reviewed,review_method,semantic_key,reviewed_at)
  values(new_id,j.language,q,s,true,'independent_ai_structural_v1',key,now()) on conflict do nothing;
  if not found then rejected_count:=rejected_count+1; continue; end if;
  pos:=pos+1;
  insert into learning_private.level_questions(level_number,language,position,question_id) values(j.level_number,j.language,pos,new_id);
  saved:=saved+1;
 end loop;
 update learning_private.level_generation_jobs set status=case when saved>0 then 'done' else 'failed' end,
  reviewed=saved,rejected=rejected_count,drafts=null,retry_at=now()+interval '15 minutes',error_code=case when saved=0 then 'review_rejected' else null end where level_generation_jobs.id=j.id;
 -- Never publish a partial level. Explicit service publication runs the same gate.
 begin
  perform public.publish_level(j.level_number);
 exception when raise_exception then null;
 end;
 -- Published counts reflect currently available questions, only after readiness.
 if exists(select 1 from learning_private.level_catalog where level_number=j.level_number and ready) then
  update learning_private.level_generation_jobs set published=reviewed where level_number=j.level_number and status='done';
 end if;
 return jsonb_build_object('generated',j.generated,'rejected',rejected_count,'reviewed',saved,'levelReady',(select ready from learning_private.level_catalog where level_number=j.level_number));
end$$;
create function public.level_generation_report()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 return (select jsonb_build_object('generated',coalesce(sum(generated),0),'rejected',coalesce(sum(rejected),0),
  'reviewed',coalesce(sum(reviewed),0),'published',(select count(*) from learning_private.level_questions a join learning_private.level_catalog c on c.level_number=a.level_number join learning_private.level_question_bank b on b.id=a.question_id where c.ready and b.reviewed),
  'readyLevels',(select count(*) from learning_private.level_catalog where ready),
  'pendingJobs',count(*) filter(where status in ('working','review','reviewing','quota_wait')))
  from learning_private.level_generation_jobs);
end$$;
revoke all on function public.set_level_generation(boolean),public.claim_level_generation(),public.stage_level_generation(uuid,jsonb,text,int),public.finish_level_generation(uuid,jsonb),public.level_generation_report() from public,anon,authenticated;
grant execute on function public.set_level_generation(boolean),public.claim_level_generation(),public.stage_level_generation(uuid,jsonb,text,int),public.finish_level_generation(uuid,jsonb),public.level_generation_report() to service_role;
commit;
