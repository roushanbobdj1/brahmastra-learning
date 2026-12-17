begin;
-- Partial opening is opt-in and fail-closed; full release remains independent.
alter table learning_private.level_path_settings add column limited_enabled boolean not null default false;
create function learning_private.level_language_ready(n integer,lang text)
returns boolean language sql stable set search_path='' as $$
 select coalesce(lang in ('en','hi') and exists(
  select 1 from learning_private.level_catalog c where c.level_number=n and c.curriculum ? lang
  and not exists(
   select 1 from learning_private.level_mix() m where
    (select count(*) from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
     where a.level_number=n and a.language=lang and b.language=lang and b.reviewed
      and b.question->>'format'=m.format and learning_private.level_question_valid(b.question,b.solution))
     < learning_private.level_required_attempts(n)*m.qty
  )
  and not exists(
   select 1 from learning_private.level_catalog scope
   where scope.level_number between (c.curriculum->>'reviewFrom')::int and n
    and not exists(select 1 from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
     where a.level_number=n and a.language=lang and b.language=lang and b.reviewed
      and b.question->>'skill'=scope.curriculum->lang->>'topic'
      and learning_private.level_question_valid(b.question,b.solution))
  )
 ),false)
$$;
create function learning_private.level_available(n integer,lang text)
returns boolean language sql stable set search_path='' as $$
 select coalesce(case
 when lang not in ('en','hi','both') or lang is null then false
 when s.enabled then exists(select 1 from learning_private.level_catalog where level_number=n and ready)
 when s.limited_enabled then case when lang='both' then
  learning_private.level_language_ready(n,'en') and learning_private.level_language_ready(n,'hi')
 else learning_private.level_language_ready(n,lang) end
 else false end,false) from learning_private.level_path_settings s where singleton
$$;
revoke all on function learning_private.level_language_ready(integer,text),learning_private.level_available(integer,text) from public,anon,authenticated;
create or replace function public.level_path_enabled() returns boolean language sql stable security definer set search_path='' as $$
 select enabled or limited_enabled from learning_private.level_path_settings where singleton;
$$;
create function public.set_level_path_limited_release(active boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 perform pg_advisory_xact_lock(501);
 if active and not (learning_private.level_language_ready(1,'en') or learning_private.level_language_ready(1,'hi'))
 then raise exception 'No reviewed complete starting level is ready'; end if;
 if active and exists(select 1 from learning_private.level_path_settings where enabled)
 then raise exception 'Full practice release is already active'; end if;
 update learning_private.level_path_settings set limited_enabled=active where singleton;
end$$;
revoke all on function public.set_level_path_limited_release(boolean) from public,anon,authenticated;
grant execute on function public.set_level_path_limited_release(boolean) to service_role;
create or replace function public.set_level_path_release(active boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 perform pg_advisory_xact_lock(501);
 if active and (select count(*) from learning_private.level_catalog where level_number<=500 and ready)<>500
 then raise exception 'All 500 initial levels must be ready before release'; end if;
 update learning_private.level_path_settings set enabled=active,limited_enabled=false where singleton;
end$$;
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
 return jsonb_build_object('level',p.current_level,'category',coalesce(l.category,'Master Plus'),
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
declare learner uuid:=auth.uid(); p learning_private.level_progress; lang text; prior learning_private.level_attempts; selected jsonb;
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
  select m.format,k.language,case when lang<>'both' then m.qty
    when (k.language='en')=(p.current_level%2=1) then m.en_qty else m.qty-m.en_qty end qty
  from learning_private.level_mix() m cross join (values('en'),('hi')) k(language)
  where lang='both' or lang=k.language
 ), picked as (
  select b.id,b.question,b.solution from quotas q cross join lateral (
   select b.id,b.question,b.solution
   from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
   left join history h on h.question_id=b.id
   left join learning_private.level_skill_stats st on st.user_id=learner and st.language=b.language and st.skill=b.question->>'skill'
   where a.level_number=p.current_level and a.language=q.language and b.language=q.language and b.reviewed
    and b.question->>'format'=q.format
   order by h.last_seen asc nulls first,
    coalesce(st.seen-st.correct,0) desc,random() limit q.qty
  ) b
 ), public_items as (
  select learning_private.level_public_item(learning_private.daily_shuffle(question,solution,null))||jsonb_build_object('id',id) item from picked
 ) select jsonb_agg(item order by random()) into selected from public_items;
 if jsonb_array_length(coalesce(selected,'[]'))<>20 then raise exception 'Reviewed bank is incomplete'; end if;
 insert into learning_private.level_attempts(user_id,level_number,language,items,answer_key)
 select learner,p.current_level,lang,selected,jsonb_object_agg(i->>'id',jsonb_build_object('question',b.question,'solution',b.solution))
 from jsonb_array_elements(selected) i join learning_private.level_question_bank b on b.id=i->>'id';
 return public.level_overview();
end$$;


create or replace function public.begin_level_weak_revision()
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); r learning_private.level_weak_revision; b record; current_n int;
begin
 perform learning_private.require_level_path(learner);
 perform learning_private.ensure_level_progress(learner);
 select * into r from learning_private.level_weak_revision where user_id=learner and finished_at is null;
 if r.id is null then
  select current_level into current_n from learning_private.level_progress where user_id=learner;
  select bank.id,bank.question,bank.solution into b
  from learning_private.level_skill_stats st join learning_private.level_question_bank bank
   on bank.language=st.language and bank.question->>'skill'=st.skill
  join learning_private.level_questions a on a.question_id=bank.id
  join learning_private.level_catalog c on c.level_number=a.level_number
  where st.user_id=learner and st.correct*100<st.seen*80 and bank.reviewed and learning_private.level_available(c.level_number,bank.language)
   and c.level_number<=current_n
   and st.language in (select lang from (values('en'),('hi')) l(lang) join public.learning_plans p on p.user_id=learner and p.language in ('both',l.lang))
  order by exists(select 1 from learning_private.level_weak_revision old where old.user_id=learner and old.question_id=bank.id),
   (st.seen-st.correct) desc,abs(c.level_number-current_n),random() limit 1;
  if not found then return null; end if;
  insert into learning_private.level_weak_revision(user_id,question_id,item,answer_key)
  values(learner,b.id,learning_private.level_public_item(learning_private.daily_shuffle(b.question,b.solution,null))||jsonb_build_object('id',b.id),
   jsonb_build_object('question',b.question,'solution',b.solution)) returning * into r;
 end if;
 return jsonb_build_object('id',r.id,'item',r.item,'feedback',r.feedback);
end$$;

commit;
