begin;

create table learning_private.practice_selection_pool_cache (
  step_number integer not null,
  language text not null,
  bank_revision bigint not null,
  candidates jsonb not null,
  primary key (step_number, language)
);
alter table learning_private.practice_selection_pool_cache enable row level security;
revoke all on learning_private.practice_selection_pool_cache from public, anon, authenticated;

-- Eligibility is shared by learners. Ranking and saved editions remain per learner.
create function learning_private.practice_selection_pool(step_key integer, lang_key text)
returns table(id text, question jsonb, solution jsonb, source text, curriculum_day integer, skill text)
language plpgsql set search_path = '' as $$
declare
  revision bigint;
  pool jsonb;
begin
  select version into revision from learning_private.practice_bank_revision where singleton;
  select c.candidates into pool from learning_private.practice_selection_pool_cache c
    where c.step_number=step_key and c.language=lang_key and c.bank_revision=revision;
  if not found then
    -- Coalesce simultaneous misses for the same step and language.
    perform pg_advisory_xact_lock(hashtextextended('practice-selection-pool:' || step_key || ':' || lang_key,0));
    select version into revision from learning_private.practice_bank_revision where singleton;
    select c.candidates into pool from learning_private.practice_selection_pool_cache c
      where c.step_number=step_key and c.language=lang_key and c.bank_revision=revision;
    if not found then
      select coalesce(jsonb_agg(to_jsonb(c)),'[]'::jsonb) into pool
      from learning_private.practice_candidates(step_key,lang_key) c;
      insert into learning_private.practice_selection_pool_cache as cached
        (step_number,language,bank_revision,candidates)
        values (step_key,lang_key,revision,pool)
      on conflict (step_number,language) do update
        set bank_revision=excluded.bank_revision,candidates=excluded.candidates
        where cached.bank_revision <= excluded.bank_revision;
    end if;
  end if;

  return query select c.id,c.question,c.solution,c.source,c.curriculum_day,c.skill
  from jsonb_to_recordset(pool) c(id text, question jsonb, solution jsonb, source text, curriculum_day integer, skill text);
end;
$$;
revoke all on function learning_private.practice_selection_pool(integer,text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION learning_private.select_practice_items(learner uuid, step_key integer, lang_key text, needed integer, mcq_only boolean DEFAULT false)
 RETURNS TABLE(id text, question jsonb, solution jsonb, curriculum_day integer)
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  with candidates as materialized (
    select * from learning_private.practice_selection_pool(step_key,lang_key)
    where needed>0 and coalesce(mcq_only,true) and question->>'type'='mcq'
    union all
    select * from learning_private.practice_candidates(step_key,lang_key)
    where needed>0 and not coalesce(mcq_only,true)
  ), observations as materialized (
    select item->>'id' as item_id,md5(lower(item->>'prompt')) as fingerprint,
      coalesce(item->>'skill',b.language || ':' || learning_private.level_for_step(a.step_number) || ':' ||
        substring(b.id from '^starter-[0-9]+-(?:en|hi)-[bfiam]-([0-9]+)-')) as skill,
      a.created_at, a.answers->(item->>'id')->>'correct' as correct
    from learning_private.practice_attempts a
    cross join lateral jsonb_array_elements(a.items) item
    left join learning_private.practice_bank b on b.id=item->>'id'
    where a.user_id=learner and a.created_at>=now()-interval '14 days'
  ), seen_counts as materialized (
    select o.fingerprint,count(*) seen from observations o group by o.fingerprint
  ), skill_state as (
    select distinct on (skill) skill,
      case when avg((correct='true')::integer)>=0.8 then 'true' else 'false' end as correct
    from observations where correct is not null
    group by skill,created_at order by skill,created_at desc
  ), scored as materialized (
    select c.*,coalesce(s.correct='false',false) as weak,
      coalesce(h.seen,0) as seen,
      random() as tie
    from candidates c left join skill_state s using(skill)
    left join seen_counts h on h.fingerprint=md5(lower(c.question->>'prompt'))
  ), review as materialized (
    select * from scored where weak
    order by case when question->>'policy_version'='3' then 0 when coalesce(question->>'format','')='paired' then 2 when source='fundamentals' then 3 else 1 end,seen,abs(curriculum_day-learning_private.practice_day_limit(step_key)),tie
    limit greatest(0,needed/5)
  ), fresh as (
    select * from scored where id not in (select id from review)
    order by weak,case when question->>'policy_version'='3' then 0 when coalesce(question->>'format','')='paired' then 2 when source='fundamentals' then 3 else 1 end,seen,abs(curriculum_day-learning_private.practice_day_limit(step_key)),tie
    limit greatest(0,needed-(select count(*) from review))
  )
  select id,question,solution,curriculum_day from review
  union all select id,question,solution,curriculum_day from fresh;
$function$;

create or replace function public.get_weekly_quiz(default_timezone text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  current_week date; edition learning_private.weekly_quizzes; selected jsonb; en_count integer; hi_count integer;
begin
  perform learning_private.require_learner(learner);
  select * into state from learning_private.practice_progress where user_id=learner;
  if not found then
    perform public.practice_overview();
    select * into state from learning_private.practice_progress where user_id=learner;
  end if;
  if not state.placed then raise exception 'Finish placement first'; end if;
  current_week := date_trunc('week',now() at time zone state.study_timezone)::date;
  perform pg_advisory_xact_lock(hashtextextended('weekly-quiz:' || learner::text,0));
  select * into edition from learning_private.weekly_quizzes where user_id=learner and week_start=current_week;
  if edition.user_id is null or (edition.result is null and exists(
    with assigned as materialized (
      select item->>'kind' as language, item->>'id' as id, lower(item->>'prompt') as prompt
      from jsonb_array_elements(edition.questions) item
    ), candidates as materialized (
      select language.code, c.id, lower(c.question->>'prompt') as prompt
      from (select distinct language as code from assigned where language in ('en','hi') order by code) language
      cross join lateral learning_private.practice_selection_pool(least(150,state.current_step),language.code) c
    )
    select 1 from assigned a where not exists(
      select 1 from candidates c where c.code=a.language and (c.id=a.id or c.prompt=a.prompt)
    )
  )) then
    select * into plan from public.learning_plans where user_id=learner;
    en_count := case when plan.language='both' then 15 when plan.language='en' then 30 else 0 end;
    hi_count := 30-en_count;
    with picked as (
      select id,question,solution,'en'::text as language
      from learning_private.select_practice_items(learner,least(150,state.current_step),'en',en_count,true)
      union all
      select id,question,solution,'hi'::text as language
      from learning_private.select_practice_items(learner,least(150,state.current_step),'hi',hi_count,true)
    ), shuffled as (
      select p.id,p.question,p.solution,p.language,
        (select jsonb_agg(value order by md5(current_week::text || ':' || p.id || ':' || value))
          from jsonb_array_elements_text(p.question->'options') value) options from picked p
    ), numbered as (
      select s.*,(select position-1 from jsonb_array_elements_text(s.options) with ordinality o(value,position)
        where value=s.solution->>'value') answer from shuffled s
    ) select jsonb_agg(jsonb_build_object('id',id,'kind',language,'skill','practice',
      'topic',learning_private.level_for_step(state.current_step),'prompt',question->>'prompt',
      'options',options,'answer',answer,'explanation',question->>'explanation') order by id)
      into selected from numbered;
    if jsonb_array_length(coalesce(selected,'[]'::jsonb))<>30 then raise exception 'Weekly practice bank is incomplete'; end if;
    insert into learning_private.weekly_quizzes(user_id,week_start,questions)
      values(learner,current_week,selected) on conflict (user_id,week_start) do update
      set questions=excluded.questions where learning_private.weekly_quizzes.result is null;
    select * into edition from learning_private.weekly_quizzes where user_id=learner and week_start=current_week;
  end if;
  return jsonb_build_object('day',current_week,
    'questions',(select jsonb_agg(item-'answer'-'explanation' order by ord)
      from jsonb_array_elements(edition.questions) with ordinality x(item,ord)),
    'result',edition.result);
end;
$$;

commit;
