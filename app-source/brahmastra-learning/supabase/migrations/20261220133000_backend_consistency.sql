begin;
-- A single private source for NEW assignments. Never change in-flight snapshots,
-- published results, release settings or editorial approval flags.
create or replace view learning_private.playable_level_questions
with (security_invoker = true) as
select a.level_number, b.id, b.language, b.question, b.solution
from learning_private.level_questions a
join learning_private.level_question_bank b on b.id=a.question_id and b.language=a.language
where learning_private.level_release_eligible(a.level_number,b.reviewed,b.owner_release_selected)
  and not exists (
    select 1 from learning_private.level_bank_review_results r
    where r.question_id=b.id and r.outcome='flagged'
  );
revoke all on learning_private.playable_level_questions from public,anon,authenticated;

create or replace function learning_private.level_language_ready(n integer,lang text)
returns boolean language sql stable set search_path='' as $$
 select coalesce(lang in ('en','hi') and exists(
  select 1 from learning_private.level_catalog c where c.level_number=n and c.curriculum ? lang
  and (select count(*) from learning_private.playable_level_questions b
    where b.level_number=n and b.language=lang
      and learning_private.level_question_valid(b.question,b.solution)) >= learning_private.level_bank_target(n)
  and not exists(
   select 1 from learning_private.level_mix() m where
    (select count(*) from learning_private.playable_level_questions b
      where b.level_number=n and b.language=lang
       and b.question->>'format'=m.format and learning_private.level_question_valid(b.question,b.solution))
       < case when n<=500 then 1 else learning_private.level_required_attempts(n)*m.qty end
  )
  and not exists(
   select 1 from learning_private.level_catalog scope
   where scope.level_number between (c.curriculum->>'reviewFrom')::int and n
    and not exists(select 1 from learning_private.playable_level_questions b
      where b.level_number=n and b.language=lang
       and b.question->>'skill'=scope.curriculum->lang->>'topic' and learning_private.level_question_valid(b.question,b.solution))
  )
 ),false)
$$;


-- A full rollout may have fewer items after quarantine. Keep the level open
-- while there are enough eligible questions for the requested attempt.
create or replace function learning_private.level_available(n integer,lang text)
returns boolean language sql stable set search_path='' as $$
 select coalesce(case
 when lang not in ('en','hi','both') or lang is null then false
 when s.enabled then exists(select 1 from learning_private.level_catalog where level_number=n and ready)
   and (n>500 or not exists (
     select 1 from (values ('en'),('hi')) k(language)
     where (lang='both' or lang=k.language)
       and (select count(*) from learning_private.playable_level_questions b
            where b.level_number=n and b.language=k.language)
           < case when lang<>'both' then learning_private.level_attempt_size(n)
                  when (k.language='en')=(n%2=1) then (learning_private.level_attempt_size(n)+1)/2
                  else learning_private.level_attempt_size(n)/2 end
   ))
 when s.limited_enabled then case when lang='both' then
  learning_private.level_language_ready(n,'en') and learning_private.level_language_ready(n,'hi')
 else learning_private.level_language_ready(n,lang) end
 else false end,false) from learning_private.level_path_settings s where singleton
$$;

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
 lang:=case when a.finished_at is null then coalesce(a.language,next_lang) else next_lang end;
 available:=(a.id is not null and a.finished_at is null) or learning_private.level_available(p.current_level,lang);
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
 -- Completed attempts keep their original language; retries use the current plan.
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
    from learning_private.playable_level_questions b
    left join history h on h.question_id=b.id
    left join learning_private.level_skill_stats st on st.user_id=learner and st.language=b.language and st.skill=b.question->>'skill'
    where b.level_number=p.current_level and b.language=q.language
   ) candidates
   order by candidates.last_seen asc nulls first,candidates.format_rank,candidates.weakness desc,random() limit q.qty
  ) b
  union all
  select b.id,b.question,b.solution from old_quotas q cross join lateral (
   select b.id,b.question,b.solution
   from learning_private.playable_level_questions b
   left join history h on h.question_id=b.id
   left join learning_private.level_skill_stats st on st.user_id=learner and st.language=b.language and st.skill=b.question->>'skill'
   where b.level_number=p.current_level and b.language=q.language
    and b.question->>'format'=q.format
   order by h.last_seen asc nulls first,coalesce(st.seen-st.correct,0) desc,random() limit q.qty
  ) b
 ), public_items as (
  select learning_private.level_public_item(learning_private.daily_shuffle(question,solution,null))||jsonb_build_object('id',id) item from picked
 ) select jsonb_agg(item order by random()) into selected from public_items;
 if jsonb_array_length(coalesce(selected,'[]'))<>size_n then raise exception 'Eligible question bank is incomplete'; end if;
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
  from learning_private.level_skill_stats st join learning_private.playable_level_questions bank
   on bank.language=st.language and bank.question->>'skill'=st.skill
  join learning_private.level_catalog c on c.level_number=bank.level_number
  where st.user_id=learner and st.correct*100<st.seen*80 and learning_private.level_available(c.level_number,bank.language)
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

create or replace function public.admin_level_overview()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform learning_private.require_editor();
 return jsonb_build_object('settings',(select to_jsonb(s) from learning_private.level_path_settings s where singleton),
 'readyLevels',(select count(*) from learning_private.level_catalog where ready),
 'learners',(select count(*) from learning_private.level_progress),
 'attempts',(select count(*) from learning_private.level_attempts),
 'passed',(select count(*) from learning_private.level_attempts where passed),
 'bank',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from
   (select language,count(*) total,count(*) filter(where owner_release_selected) selected,count(*) filter(where reviewed) reviewed from learning_private.level_question_bank group by language order by language)x),
 'coverage',(select coalesce(jsonb_agg(to_jsonb(x) order by x.level),'[]'::jsonb) from
   (select c.level_number level,c.category,c.ready,
      count(b.id) filter(where b.language='en') en,
      count(b.id) filter(where b.language='hi') hi,
      learning_private.level_bank_target(c.level_number) target
    from learning_private.level_catalog c left join learning_private.playable_level_questions b on b.level_number=c.level_number group by c.level_number,c.category,c.ready)x),
 'jobs',(select coalesce(jsonb_agg(to_jsonb(j)),'[]'::jsonb) from (select status,count(*) from learning_private.level_generation_jobs group by status)j));
end$$;

create or replace function learning_private.level_weekly_quiz(learner uuid,default_timezone text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare tz text; current_week date; edition learning_private.weekly_quizzes; lang text; selected jsonb;
begin
 perform learning_private.require_level_path(learner);
 if learner is distinct from auth.uid() then raise exception 'Learner mismatch';end if;
 select timezone into tz from public.profiles where user_id=learner;
 if tz is null or not exists(select 1 from pg_timezone_names where name=tz) then tz:='Asia/Kolkata'; end if;
 current_week:=date_trunc('week',now() at time zone tz)::date;
 perform pg_advisory_xact_lock(hashtextextended('weekly-quiz:'||learner::text,0));
 select * into edition from learning_private.weekly_quizzes where user_id=learner and week_start=current_week;
 if edition.user_id is null then
  select language into lang from public.learning_plans where user_id=learner;
  if lang not in ('en','hi','both') or lang is null then raise exception 'Choose a language';end if;
  with completed as (
   select distinct level_number from learning_private.level_attempts where user_id=learner and passed and (finished_at at time zone tz)::date between current_week and current_week+6
  ), pool as (
   select b.id,b.question,b.solution,b.language,b.level_number,
    row_number() over(partition by b.language order by random()) rn
   from completed c join learning_private.playable_level_questions b using(level_number)
   where b.question->>'type'='mcq' and jsonb_array_length(b.question->'options')=4
    and learning_private.level_question_valid(b.question,b.solution)
    and (lang='both' or b.language=lang)
  ), picked as (select * from pool where rn<=case when lang='both' then 15 else 30 end),
  shuffled as (
   select p.*,(select jsonb_agg(value order by random()) from jsonb_array_elements_text(p.question->'options') value) opts from picked p
  )
  select jsonb_agg(jsonb_build_object('id',id,'kind',language,'skill','practice','topic','Level '||level_number,
    'prompt',case when coalesce(question->>'passage','')<>'' then question->>'passage'||E'\n\n'||(question->>'prompt') else question->>'prompt' end,
    'options',opts,'answer',(select ord-1 from jsonb_array_elements_text(opts) with ordinality x(value,ord) where value=solution->>'value'),
    'explanation',question->>'explanation') order by random()) into selected from shuffled;
  if jsonb_array_length(coalesce(selected,'[]'::jsonb))<>30 then raise exception 'Complete more levels this week to unlock the 30-question weekly test';end if;
  insert into learning_private.weekly_quizzes(user_id,week_start,questions) values(learner,current_week,selected)
  on conflict(user_id,week_start) do nothing;
  select * into edition from learning_private.weekly_quizzes where user_id=learner and week_start=current_week;
 end if;
 return jsonb_build_object('day',current_week,'questions',(select jsonb_agg(item-'answer'-'explanation' order by ord) from jsonb_array_elements(edition.questions) with ordinality x(item,ord)),'result',edition.result);
end$$;
revoke all on function learning_private.level_weekly_quiz(uuid,text) from public,anon,authenticated;

create or replace function public.record_gemini_call(feature_key text, model_key text, status_code integer,
  prompt_tokens integer, response_tokens integer, billed_tokens integer)
returns void language plpgsql security definer set search_path='' as $$
begin
  if feature_key not in ('practice-generator','practice-review','editorial-ai','application-writing','learning-tutor','weekly-review','speaking-coach','learning-planner','current-affairs-daily')
    or model_key !~ '^gemini-[a-zA-Z0-9._-]{1,72}$' or status_code not between 0 and 599
    or least(prompt_tokens,response_tokens,billed_tokens)<0
    or greatest(prompt_tokens,response_tokens,billed_tokens)>10000000 then return; end if;
  insert into learning_private.gemini_usage values(learning_private.common_today(),feature_key,model_key,1,
    (status_code<200 or status_code>=300)::int,(status_code=429)::int,prompt_tokens,response_tokens,billed_tokens)
    on conflict(day,feature,model) do update set
      requests=gemini_usage.requests+1,errors=gemini_usage.errors+excluded.errors,
      throttled=gemini_usage.throttled+excluded.throttled,input_tokens=gemini_usage.input_tokens+excluded.input_tokens,
      output_tokens=gemini_usage.output_tokens+excluded.output_tokens,total_tokens=gemini_usage.total_tokens+excluded.total_tokens;
end $$;

revoke all on function public.record_gemini_call(text,text,integer,integer,integer,integer) from public,anon,authenticated;
grant execute on function public.record_gemini_call(text,text,integer,integer,integer,integer) to service_role;

commit;
