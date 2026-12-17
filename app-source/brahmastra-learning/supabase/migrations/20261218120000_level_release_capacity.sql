begin;
-- The agreed final inventory needs 3/4/5 complete attempts for ordinary,
-- revision and mastery levels. Apply only while both rollout gates are paused.
select pg_advisory_xact_lock(502);
select pg_advisory_xact_lock(501);
do $$ begin
 if exists(select 1 from learning_private.level_path_settings where enabled or generation_enabled)
 then raise exception 'Pause both practice release and generation before upgrading capacity'; end if;
end $$;
create function learning_private.level_required_attempts(level_key integer)
returns integer language sql immutable strict set search_path='' as $$
 select case when level_key%100=0 then 5 when level_key%10=0 then 4 else 3 end
$$;
revoke all on function learning_private.level_required_attempts(integer) from public,anon,authenticated;

create or replace function public.publish_level(level_key integer, release_day date default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare l text; m record;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 perform pg_advisory_xact_lock(501);
 if not exists(select 1 from learning_private.level_catalog where level_number=level_key
  and curriculum ? 'en' and curriculum ? 'hi') then raise exception 'Curriculum not prepared'; end if;
 for l in select unnest(array['en','hi']) loop
  for m in select * from learning_private.level_mix() loop
   if (select count(*) from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
    where a.level_number=level_key and a.language=l and b.language=l and b.reviewed
     and b.question->>'format'=m.format and learning_private.level_question_valid(b.question,b.solution)) < learning_private.level_required_attempts(level_key)*m.qty
   then raise exception 'Level % lacks reviewed % % questions (need %)',level_key,l,m.format,learning_private.level_required_attempts(level_key)*m.qty; end if;
  end loop;
  -- Every topic in a checkpoint's declared scope must occur in its bank.
  if exists(select 1 from learning_private.level_catalog c
    where c.level_number between (select (curriculum->>'reviewFrom')::int from learning_private.level_catalog where level_number=level_key) and level_key
    and not exists(select 1 from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
      where a.level_number=level_key and a.language=l and b.language=l and b.reviewed
      and b.question->>'skill'=c.curriculum->l->>'topic'
      and learning_private.level_question_valid(b.question,b.solution)))
  then raise exception 'Level % lacks coverage of the % curriculum scope',level_key,l; end if;
 end loop;
 update learning_private.level_catalog set ready=true,released_on=coalesce(released_on,release_day,current_date) where level_number=level_key;
 return true;
end$$;

create or replace function public.claim_level_generation()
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
  select c.level_number,k.language,m.format,greatest(1,learning_private.level_required_attempts(c.level_number)*m.qty-coalesce(counts.n,0)) deficit into target
  from learning_private.level_catalog c cross join (values('en'),('hi')) k(language)
  cross join learning_private.level_mix() m
  left join lateral (select count(*) n from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
    where a.level_number=c.level_number and a.language=k.language and b.language=k.language and b.reviewed and b.question->>'format'=m.format and learning_private.level_question_valid(b.question,b.solution)) counts on true
  where not c.ready and c.curriculum ? 'en' and c.curriculum ? 'hi' and (coalesce(counts.n,0)<learning_private.level_required_attempts(c.level_number)*m.qty or (m.format='mcq' and exists(
    select 1 from learning_private.level_catalog scope where scope.level_number between (c.curriculum->>'reviewFrom')::int and c.level_number
    and not exists(select 1 from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
     where a.level_number=c.level_number and a.language=k.language and b.language=k.language and b.reviewed and b.question->>'skill'=scope.curriculum->k.language->>'topic' and learning_private.level_question_valid(b.question,b.solution)))))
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


-- A previous ready flag cannot stand for the higher quota. The rollout is
-- paused above; retain all questions, attempts, historical release dates.
update learning_private.level_catalog c set ready=false
where c.ready and exists(
 select 1 from (values('en'),('hi')) k(language) cross join learning_private.level_mix() m
 where (select count(*) from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
   where a.level_number=c.level_number and a.language=k.language and b.language=k.language and b.reviewed
     and b.question->>'format'=m.format and learning_private.level_question_valid(b.question,b.solution))
    < learning_private.level_required_attempts(c.level_number)*m.qty
);
commit;
