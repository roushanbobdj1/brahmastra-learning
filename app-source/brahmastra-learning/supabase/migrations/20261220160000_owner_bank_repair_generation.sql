begin;
-- Permit owner-selected release and quota-controlled generation to coexist.
-- A successful independent review replaces one flagged slot of the same type/topic.
-- Existing questions, review verdicts and attempt snapshots are retained.
select pg_advisory_xact_lock(502);
alter table learning_private.level_path_settings drop constraint if exists owner_draft_no_generation;
alter table learning_private.level_generation_jobs add column if not exists repair_skill text;

CREATE OR REPLACE FUNCTION public.claim_level_generation()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j learning_private.level_generation_jobs; target record; desired integer; highest integer; n integer; phase text; owner_mode boolean; repair record;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 perform pg_advisory_xact_lock(502);
 if not (select generation_enabled from learning_private.level_path_settings where singleton) then return null; end if;
 select owner_draft_release into owner_mode from learning_private.level_path_settings where singleton;
 -- Recover crashed workers. A staged draft survives quota errors.
 update learning_private.level_generation_jobs set status=case when drafts is not null then 'review' else 'failed' end,
  error_code='lease_expired',retry_at=now() where status in ('working','reviewing') and started_at<now()-interval '10 minutes';
 if owner_mode then
   update learning_private.level_generation_jobs set status='failed',error_code='superseded_owner_mode',retry_at=now()
   where level_number<=500 and repair_skill is null and status in ('working','reviewing','review','quota_wait');
 end if;
 if exists(select 1 from learning_private.level_generation_jobs where status in ('working','reviewing')) then return null; end if;
 if exists(select 1 from learning_private.level_generation_jobs where status='quota_wait' and retry_at>now()) then return null; end if;
 select * into j from learning_private.level_generation_jobs where status in ('review','quota_wait') and retry_at<=now()
  order by retry_at,id limit 1 for update;
 if found then
  phase:=case when j.drafts is null then 'generate' else 'review' end;
  update learning_private.level_generation_jobs set status=case when phase='review' then 'reviewing' else 'working' end,started_at=now() where id=j.id returning * into j;
 else
  -- Repair actual quarantined owner slots first, retaining question type and topic.
  if owner_mode then
   select a.level_number,b.language,b.question->>'format' format,b.question->>'skill' skill,count(*) deficit
   into repair
   from learning_private.level_bank_review_results r
   join learning_private.level_question_bank b on b.id=r.question_id
   join learning_private.level_questions a on a.question_id=b.id
   where r.outcome='flagged' and b.owner_release_selected and a.level_number<=500
     and not exists(select 1 from learning_private.level_generation_jobs old where old.level_number=a.level_number
      and old.language=b.language and old.format=b.question->>'format' and old.repair_skill=b.question->>'skill'
      and old.status='failed' and old.retry_at>now())
   group by a.level_number,b.language,b.question->>'format',b.question->>'skill'
   order by a.level_number,b.language,b.question->>'format',b.question->>'skill' limit 1;
   if found then
    insert into learning_private.level_generation_jobs(level_number,language,format,requested,repair_skill)
     values(repair.level_number,repair.language,repair.format,least(repair.deficit,8),repair.skill) returning * into j;
    phase:='generate';
   elsif exists(select 1 from learning_private.level_bank_review_results r join learning_private.level_question_bank b on b.id=r.question_id where r.outcome='flagged' and b.owner_release_selected) then
    -- Respect a failed repair's retry window before spending quota on Master Plus.
    return null;
   end if;
  end if;
  if j.id is null then
  -- Seed the initial 500 first. Once all are ready, prepare a five-level buffer.
  if (select count(*) from learning_private.level_catalog where level_number<=500 and ready)=500 then
   select greatest(501,coalesce(max(current_level),501))+5 into desired from learning_private.level_progress;
   select max(level_number) into highest from learning_private.level_catalog;
   if highest<desired then
    for n in highest+1..desired loop perform public.create_master_plus_level(); end loop;
   end if;
  end if;
  select c.level_number,k.language,m.format,
   greatest(1,case when c.level_number<=500 then
     greatest(learning_private.level_bank_target(c.level_number)-totals.n,1-counts.n)
    else learning_private.level_required_attempts(c.level_number)*m.qty-counts.n end) deficit into target
  from learning_private.level_catalog c cross join (values('en'),('hi')) k(language)
  cross join learning_private.level_mix() m
  cross join lateral (select count(*) n from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
    where a.level_number=c.level_number and a.language=k.language and b.language=k.language and b.reviewed and learning_private.level_question_valid(b.question,b.solution)) totals
  cross join lateral (select count(*) n from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
    where a.level_number=c.level_number and a.language=k.language and b.language=k.language and b.reviewed and b.question->>'format'=m.format and learning_private.level_question_valid(b.question,b.solution)) counts
  where not c.ready and (not owner_mode or c.level_number>500) and c.curriculum ? 'en' and c.curriculum ? 'hi' and (
    (c.level_number<=500 and (totals.n<learning_private.level_bank_target(c.level_number) or counts.n<1))
    or (c.level_number>500 and counts.n<learning_private.level_required_attempts(c.level_number)*m.qty)
    or (m.format='mcq' and exists(
       select 1 from learning_private.level_catalog scope where scope.level_number between (c.curriculum->>'reviewFrom')::int and c.level_number
         and not exists(select 1 from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
           where a.level_number=c.level_number and a.language=k.language and b.language=k.language and b.reviewed and b.question->>'skill'=scope.curriculum->k.language->>'topic' and learning_private.level_question_valid(b.question,b.solution))))
   )
   and not exists(select 1 from learning_private.level_generation_jobs old where old.level_number=c.level_number and old.language=k.language
    and old.format=m.format and old.status='failed' and old.retry_at>now())
  order by c.level_number,k.language,case when counts.n=0 then 0 else 1 end,
    counts.n::numeric/m.qty,m.format limit 1;
  if not found then return null; end if;
  insert into learning_private.level_generation_jobs(level_number,language,format,requested)
   values(target.level_number,target.language,target.format,least(target.deficit,8)) returning * into j;
  phase:='generate';
  end if;
 end if;
 return jsonb_build_object('id',j.id,'phase',phase,'level',j.level_number,'language',j.language,'format',j.format,'needed',j.requested,'drafts',j.drafts,
  'curriculum',(select curriculum from learning_private.level_catalog where level_number=j.level_number),
  'assessment',(select assessment from learning_private.level_catalog where level_number=j.level_number),
  'repair',j.repair_skill is not null,'preferredSkill',coalesce(j.repair_skill,(select c.curriculum->j.language->>'topic' from learning_private.level_catalog c
   where c.level_number between (select (curriculum->>'reviewFrom')::int from learning_private.level_catalog where level_number=j.level_number) and j.level_number
   order by (select count(*) from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
    where a.level_number=j.level_number and a.language=j.language and b.reviewed and b.question->>'skill'=c.curriculum->j.language->>'topic'),c.level_number limit 1)),
  'scope',(select coalesce(jsonb_agg(distinct c.curriculum->j.language),'[]'::jsonb) from learning_private.level_catalog c
   where c.level_number between (select (curriculum->>'reviewFrom')::int from learning_private.level_catalog where level_number=j.level_number) and j.level_number),
  'examples',(select coalesce(jsonb_agg(x),'[]'::jsonb) from (
   select b.question->>'prompt' prompt,b.semantic_key,b.question->>'skill' skill from learning_private.level_questions a
   join learning_private.level_question_bank b on b.id=a.question_id where a.language=j.language and a.level_number between greatest(1,j.level_number-15) and j.level_number+2
   and (b.reviewed or (j.repair_skill is not null and b.owner_release_selected)) and b.question->>'format'=j.format order by abs(a.level_number-j.level_number),a.position limit 50) x));
end$function$;

CREATE OR REPLACE FUNCTION public.finish_level_generation(job_key uuid, verdicts jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j learning_private.level_generation_jobs; d jsonb; v jsonb; q jsonb; s jsonb; idx int; key text; new_id text; saved int:=0; rejected_count int:=0; pos int; replacement text; owner_mode boolean;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 perform pg_advisory_xact_lock(502);
 if not (select generation_enabled from learning_private.level_path_settings where singleton) then return jsonb_build_object('status','paused'); end if;
 select * into j from learning_private.level_generation_jobs where level_generation_jobs.id=job_key for update;
 if not found or j.status<>'reviewing' then return jsonb_build_object('status','not_claimed'); end if;
 select owner_draft_release into owner_mode from learning_private.level_path_settings where singleton;
 if (j.repair_skill is not null and not owner_mode) or (owner_mode and j.level_number<=500 and j.repair_skill is null) then
  update learning_private.level_generation_jobs set status='failed',error_code='release_mode_changed',retry_at=now() where id=j.id;
  return jsonb_build_object('status','release_mode_changed');
 end if;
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
  replacement:=null;
  if j.repair_skill is not null then
   if q->>'skill' is distinct from j.repair_skill or exists(
    select 1 from learning_private.level_question_bank old
    where old.language=j.language and (old.owner_release_selected or old.reviewed)
      and learning_private.level_prompt_key(old.question)=learning_private.level_prompt_key(q)
   ) then rejected_count:=rejected_count+1; continue; end if;
   select b.id into replacement from learning_private.level_question_bank b
    join learning_private.level_questions a on a.question_id=b.id
    join learning_private.level_bank_review_results r on r.question_id=b.id
    where b.owner_release_selected and r.outcome='flagged' and a.level_number=j.level_number
     and b.language=j.language and b.question->>'format'=j.format and b.question->>'skill'=j.repair_skill
    order by a.position limit 1 for update of b;
   if not found then rejected_count:=rejected_count+1; continue; end if;
  end if;
  new_id:='level-'||j.id||'-'||idx;
  insert into learning_private.level_question_bank(id,language,question,solution,reviewed,review_method,semantic_key,reviewed_at,owner_release_selected)
  values(new_id,j.language,q,s,true,'independent_ai_structural_v1',key,now(),replacement is not null) on conflict do nothing;
  if not found then rejected_count:=rejected_count+1; continue; end if;
  pos:=pos+1;
  insert into learning_private.level_questions(level_number,language,position,question_id) values(j.level_number,j.language,pos,new_id);
  if replacement is not null then
   update learning_private.level_question_bank set owner_release_selected=false where id=replacement;
  end if;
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
end$function$;

commit;
