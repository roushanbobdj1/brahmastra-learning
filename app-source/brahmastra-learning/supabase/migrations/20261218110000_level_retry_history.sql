begin;
-- Preserve quotas, resume, reviewed-only inventory, and the existing release gate.
-- Exhaust unseen questions per format/language before least-recent reuse.
create or replace function public.begin_level()
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); p learning_private.level_progress; lang text; prior learning_private.level_attempts; selected jsonb;
begin
 perform learning_private.require_level_path(learner);
 perform learning_private.ensure_level_progress(learner);
 select * into p from learning_private.level_progress where user_id=learner for update;
 if not exists(select 1 from learning_private.level_catalog where level_number=p.current_level and ready) then return public.level_overview(); end if;
 select * into prior from learning_private.level_attempts where user_id=learner and level_number=p.current_level order by created_at desc,id desc limit 1;
 if prior.id is not null and prior.finished_at is null then return public.level_overview(); end if;
 select language into lang from public.learning_plans where user_id=learner;
 if prior.id is not null then lang:=prior.language; end if;
 if lang is null or lang not in ('en','hi','both') then raise exception 'Choose a language'; end if;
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

commit;
