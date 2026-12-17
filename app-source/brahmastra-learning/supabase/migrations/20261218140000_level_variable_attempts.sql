begin;
-- Revised 500-level release policy. It does not approve any draft or enable
-- production release. Apply only when both rollout modes and generation are paused.
select pg_advisory_xact_lock(502);
select pg_advisory_xact_lock(501);
do $$ begin
 if exists(select 1 from learning_private.level_path_settings where enabled or limited_enabled or generation_enabled)
 then raise exception 'Pause both practice release modes and generation before upgrading'; end if;
end $$;

create function learning_private.level_attempt_size(n integer)
returns integer language sql immutable strict set search_path='' as $$
 select case when n<=200 then 10 when n<=400 then 15 else 20 end
$$;
create function learning_private.level_bank_target(n integer)
returns integer language sql immutable strict set search_path='' as $$
 select case when n<=100 then 40 when n<=200 then 50 when n<=300 then 60
   when n<=400 then 70 when n<=500 then 90 else 20*learning_private.level_required_attempts(n) end
$$;
revoke all on function learning_private.level_attempt_size(integer),learning_private.level_bank_target(integer) from public,anon,authenticated;

-- Keep existing 20-item snapshots resumable. Only newly created attempts
-- follow the level-sized policy; grading below uses the saved item count.
alter table learning_private.level_attempts drop constraint level_attempts_items_check;
alter table learning_private.level_attempts add constraint level_attempt_items_length
 check(jsonb_typeof(items)='array' and jsonb_array_length(items) in (10,15,20));

create or replace function learning_private.level_language_ready(n integer,lang text)
returns boolean language sql stable set search_path='' as $$
 select coalesce(lang in ('en','hi') and exists(
  select 1 from learning_private.level_catalog c where c.level_number=n and c.curriculum ? lang
  and (select count(*) from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
    where a.level_number=n and a.language=lang and b.language=lang and b.reviewed
      and learning_private.level_question_valid(b.question,b.solution)) >= learning_private.level_bank_target(n)
  and not exists(
   select 1 from learning_private.level_mix() m where
    (select count(*) from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
      where a.level_number=n and a.language=lang and b.language=lang and b.reviewed
       and b.question->>'format'=m.format and learning_private.level_question_valid(b.question,b.solution))
       < case when n<=500 then 1 else learning_private.level_required_attempts(n)*m.qty end
  )
  and not exists(
   select 1 from learning_private.level_catalog scope
   where scope.level_number between (c.curriculum->>'reviewFrom')::int and n
    and not exists(select 1 from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
      where a.level_number=n and a.language=lang and b.language=lang and b.reviewed
       and b.question->>'skill'=scope.curriculum->lang->>'topic' and learning_private.level_question_valid(b.question,b.solution))
  )
 ),false)
$$;

create or replace function public.publish_level(level_key integer, release_day date default null)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 perform pg_advisory_xact_lock(501);
 if not (learning_private.level_language_ready(level_key,'en') and learning_private.level_language_ready(level_key,'hi'))
 then raise exception 'Level % lacks its complete reviewed bank or curriculum scope',level_key; end if;
 update learning_private.level_catalog set ready=true,released_on=coalesce(released_on,release_day,current_date) where level_number=level_key;
 return true;
end$$;

-- Full release requires currently reviewed capacity, not stale ready flags.
create or replace function public.set_level_path_release(active boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 perform pg_advisory_xact_lock(501);
 if active and ((select count(*) from learning_private.level_catalog where level_number<=500 and ready)<>500
   or exists(select 1 from generate_series(1,500) n where not
     (learning_private.level_language_ready(n,'en') and learning_private.level_language_ready(n,'hi'))))
 then raise exception 'All 500 initial levels must be ready before release'; end if;
 update learning_private.level_path_settings set enabled=active,limited_enabled=false where singleton;
end$$;

-- Re-evaluate earlier ready flags under the revised policy; never delete data.
update learning_private.level_catalog c set ready=false
where c.ready and not (learning_private.level_language_ready(c.level_number,'en') and learning_private.level_language_ready(c.level_number,'hi'));

create or replace function public.level_overview()
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); p learning_private.level_progress;
 a learning_private.level_attempts; l learning_private.level_catalog; stats jsonb; weak jsonb; lang text; next_lang text; available boolean;
begin
 perform learning_private.require_level_path(learner);
 perform learning_private.ensure_level_progress(learner);
 select * into p from learning_private.level_progress where user_id=learner;
 select * into l from learning_private.level_catalog where level_number=p.current_level;
 select * into a from learning_private.level_attempts where user_id=learner and level_number=p.current_level
  order by (finished_at is null) desc,created_at desc,id desc limit 1;
 select language into next_lang from public.learning_plans where user_id=learner;
 lang:=coalesce(a.language,next_lang);
 available:=learning_private.level_available(p.current_level,lang);
 select jsonb_build_object('answered',coalesce(sum(seen),0),
  'accuracy',case when sum(seen)>0 then round(100.0*sum(correct)/sum(seen),1) else null end) into stats
 from learning_private.level_skill_stats where user_id=learner;
 -- independently count passed attempts; migrated progress is displayed separately
 stats:=coalesce(stats,'{}')||jsonb_build_object('passed',(select count(*) from learning_private.level_attempts where user_id=learner and passed));
 select coalesce(jsonb_agg(to_jsonb(w)),'[]'::jsonb) into weak from (
  select language,skill,seen,correct,last_feedback from learning_private.level_skill_stats
  where user_id=learner and correct<seen and correct*100<seen*80 order by (seen-correct) desc,language,skill limit 8) w;
 return jsonb_build_object('level',p.current_level,'attemptSize',learning_private.level_attempt_size(p.current_level),'category',coalesce(l.category,'Master Plus'),
  'categoryLevel',coalesce(l.category_level,p.current_level-500),'entryGrade','Class 5+',
  'assessment',coalesce(l.assessment,'practice'),'curriculum',coalesce(l.curriculum,'{}'),
  'ready',available,'masterPlus',p.current_level>500,'nextLevel',p.current_level+1,
  'nextReady',coalesce(learning_private.level_available(p.current_level+1,next_lang),false),
  'generationStatus',case when available then 'ready' when not (select generation_enabled from learning_private.level_path_settings where singleton) then 'paused'
   when exists(select 1 from learning_private.level_generation_jobs where level_number=p.current_level and status='quota_wait' and retry_at>now()) then 'quota_wait' else 'preparing' end,
  'stats',stats,'weakTopics',weak,'mappedLevel',(select mapped_level from learning_private.level_migration_log where user_id=learner),
  'attempt',case when a.id is null then null else jsonb_build_object('id',a.id,'language',a.language,'items',a.items,
   'answers',a.answers,'score',a.score,'passed',a.passed,'finished',a.finished_at is not null) end);
end$$;

create or replace function public.begin_level()
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); p learning_private.level_progress; lang text; prior learning_private.level_attempts; selected jsonb; size_n integer;
begin
 perform learning_private.require_level_path(learner);
 perform learning_private.ensure_level_progress(learner);
 select * into p from learning_private.level_progress where user_id=learner for update;
 select * into prior from learning_private.level_attempts where user_id=learner and level_number=p.current_level order by created_at desc,id desc limit 1;
 if prior.id is not null and prior.finished_at is null then return public.level_overview(); end if;
 select language into lang from public.learning_plans where user_id=learner;
 if prior.id is not null then lang:=prior.language; end if;
 if lang is null or lang not in ('en','hi','both') then raise exception 'Choose a language'; end if;
 if not learning_private.level_available(p.current_level,lang) then return public.level_overview(); end if;
 size_n:=learning_private.level_attempt_size(p.current_level);
 -- One history scan per attempt; NULL last_seen is an unseen question.
 with history as materialized (
  select i->>'id' question_id,max(h.seq) last_seen
  from (
   select items,row_number() over(order by created_at,id) seq
   from learning_private.level_attempts
   where user_id=learner and level_number=p.current_level
  ) h cross join lateral jsonb_array_elements(h.items) i
  group by 1
 ), quotas as (
  -- Single language: full size. Both: near-equal allocation with alternating
  -- extra item on odd-sized attempts.
  select k.language,case when lang<>'both' then size_n
   when (k.language='en')=(p.current_level%2=1) then (size_n+1)/2
   else size_n/2 end qty
  from (values('en'),('hi')) k(language)
  where p.current_level<=500 and (lang='both' or lang=k.language)
 ), old_quotas as (
  -- Preserve the fixed-format Master Plus contract beyond the initial 500.
  select m.format,k.language,case when lang<>'both' then m.qty
    when (k.language='en')=(p.current_level%2=1) then m.en_qty else m.qty-m.en_qty end qty
  from learning_private.level_mix() m cross join (values('en'),('hi')) k(language)
  where p.current_level>500 and (lang='both' or lang=k.language)
 ), picked as (
  select b.id,b.question,b.solution from quotas q cross join lateral (
   select candidates.id,candidates.question,candidates.solution from (
    select b.id,b.question,b.solution,h.last_seen,
     coalesce(st.seen-st.correct,0) weakness,
     row_number() over(partition by b.question->>'format',h.last_seen
       order by coalesce(st.seen-st.correct,0) desc,random()) format_rank
    from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
    left join history h on h.question_id=b.id
    left join learning_private.level_skill_stats st on st.user_id=learner and st.language=b.language and st.skill=b.question->>'skill'
    where a.level_number=p.current_level and a.language=q.language and b.language=q.language and b.reviewed
   ) candidates
   order by candidates.last_seen asc nulls first,candidates.format_rank,candidates.weakness desc,random() limit q.qty
  ) b
  union all
  select b.id,b.question,b.solution from old_quotas q cross join lateral (
   select b.id,b.question,b.solution
   from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
   left join history h on h.question_id=b.id
   left join learning_private.level_skill_stats st on st.user_id=learner and st.language=b.language and st.skill=b.question->>'skill'
   where a.level_number=p.current_level and a.language=q.language and b.language=q.language and b.reviewed
    and b.question->>'format'=q.format
   order by h.last_seen asc nulls first,coalesce(st.seen-st.correct,0) desc,random() limit q.qty
  ) b
 ), public_items as (
  select learning_private.level_public_item(learning_private.daily_shuffle(question,solution,null))||jsonb_build_object('id',id) item from picked
 ) select jsonb_agg(item order by random()) into selected from public_items;
 if jsonb_array_length(coalesce(selected,'[]'))<>size_n then raise exception 'Reviewed bank is incomplete'; end if;
 insert into learning_private.level_attempts(user_id,level_number,language,items,answer_key)
 select learner,p.current_level,lang,selected,jsonb_object_agg(i->>'id',jsonb_build_object('question',b.question,'solution',b.solution))
 from jsonb_array_elements(selected) i join learning_private.level_question_bank b on b.id=i->>'id';
 return public.level_overview();
end$$;

create or replace function public.submit_level(attempt_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); a learning_private.level_attempts; p learning_private.level_progress; n integer; size_n integer; pass boolean;
begin
 perform learning_private.require_level_path(learner);
 perform learning_private.ensure_level_progress(learner);
 select * into a from learning_private.level_attempts where id=attempt_id and user_id=learner for update;
 if not found then raise exception 'Attempt not found'; end if;
 if a.finished_at is not null then return public.level_overview(); end if;
 select * into p from learning_private.level_progress where user_id=learner for update;
 if a.level_number<>p.current_level then raise exception 'Level has changed'; end if;
 size_n:=jsonb_array_length(a.items);
 if (select count(*) from jsonb_object_keys(a.answers))<>size_n then raise exception 'Answer all % questions',size_n; end if;
 select count(*) into n from jsonb_each(a.answers) x where x.value->>'correct'='true';
 pass:=n*5>=size_n*4 and (a.language<>'both' or (
  (select count(distinct i->>'language') from jsonb_array_elements(a.items) i)=2
  and not exists(select 1 from jsonb_array_elements(a.items) i group by i->>'language'
   having count(*) filter(where a.answers->(i->>'id')->>'correct'='true')*5<count(*)*4)));
 update learning_private.level_attempts set score=n,passed=pass,finished_at=now() where id=a.id;
 if pass then update learning_private.level_progress set current_level=current_level+1,updated_at=now() where user_id=learner; end if;
 return public.level_overview();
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
  where not c.ready and c.curriculum ? 'en' and c.curriculum ? 'hi' and (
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

commit;
