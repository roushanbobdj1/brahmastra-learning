begin;
-- Recognition is the entry prerequisite for Hindi; matra/halant theory comes later.
-- Keep canonical prompt copies eligible when old sessions used a different step ID.
create index if not exists practice_bank_fundamentals on learning_private.practice_bank(language)
  where published and source='fundamentals';

create or replace function learning_private.practice_candidates(step_key integer, lang_key text)
returns table(id text, question jsonb, solution jsonb, source text, curriculum_day integer, skill text)
language plpgsql stable set search_path = '' as $$
begin
  return query with positioned as (
    select b.*,
      case when b.source='fundamentals' then 0
        when b.id ~ '^starter-[0-9]+-(en|hi)-[bfiam]-[0-9]+-[0-9]+$'
          then substring(b.id from '^starter-[0-9]+-(?:en|hi)-[bfiam]-([0-9]+)-')::integer
        when b.source='curated-lexicon' then 15
        when b.question->>'policy_version'='2' and b.question->>'curriculum_day' ~ '^[0-9]{1,2}$'
          then (b.question->>'curriculum_day')::integer end as day_number
    from learning_private.practice_bank b
    where b.published and b.language=lang_key and
      (b.step_number between greatest(learning_private.step_for_level(learning_private.level_for_step(step_key)),step_key-3) and step_key
        or (step_key between 1 and 10 and b.source='fundamentals'))
  ), eligible as (
    select p.*, coalesce(nullif(p.question->>'skill',''),p.language || ':' ||
      learning_private.level_for_step(step_key) || ':' || p.day_number) as skill_key
    from positioned p
    where not (step_key=1 and lang_key='hi' and p.source<>'fundamentals')
      and p.day_number between 0 and learning_private.practice_day_limit(step_key)
      and (step_key>10 or (p.source<>'curated-lexicon'
        and (p.source<>'gemini' or p.question->>'reviewed'='true')
        and (step_key>2 or p.question->>'type'='mcq')))
  )
  select distinct on (md5(lower(e.question->>'prompt'))) e.id,
    e.question || jsonb_build_object('skill',e.skill_key,'curriculum_day',e.day_number),
    e.solution,e.source,e.day_number,e.skill_key
  from eligible e order by md5(lower(e.question->>'prompt')),e.id;
end;
$$;

create or replace function learning_private.refresh_practice_items(
  learner uuid, step_key integer, assigned jsonb, answered jsonb)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare item jsonb; replacement record; output jsonb := '[]'::jsonb;
  lang text; pool jsonb;
begin
  select jsonb_agg(to_jsonb(c)) into pool from (
    select * from learning_private.practice_candidates(step_key,'en')
    union all select * from learning_private.practice_candidates(step_key,'hi')
  ) c;
  for item in select value from jsonb_array_elements(assigned) loop
    lang := item->>'language';
    if answered ? (item->>'id') or exists(select 1 from jsonb_array_elements(pool) c
      where c->>'id'=item->>'id' or lower(c->'question'->>'prompt')=lower(item->>'prompt')) then
      output := output || jsonb_build_array(item);
      continue;
    end if;
    select c->>'id' as id,c->'question' as question into replacement from jsonb_array_elements(pool) c
    where c->'question'->>'language'=lang and not exists(select 1 from jsonb_array_elements(assigned || output) used
      where used->>'id'=c->>'id' or lower(used->>'prompt')=lower(c->'question'->>'prompt'))
    order by (c->>'curriculum_day')::integer desc,random() limit 1;
    if replacement.id is null then raise exception 'Level-safe replacement bank is incomplete'; end if;
    item := learning_private.public_item(replacement.question) || jsonb_build_object('id',replacement.id);
    foreach lang in array array['options','left','right','tiles'] loop
      if item ? lang then
        item := jsonb_set(item,array[lang],(select jsonb_agg(value order by random())
          from jsonb_array_elements(item->lang) value));
      end if;
    end loop;
    output := output || jsonb_build_array(item);
  end loop;
  return output;
end;
$$;

create or replace function public.get_weekly_quiz(default_timezone text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  current_week date; edition learning_private.weekly_quizzes; selected jsonb; en_count integer; hi_count integer;
begin
  perform learning_private.require_learner(learner);
  perform public.practice_overview();
  select * into plan from public.learning_plans where user_id=learner;
  select * into state from learning_private.practice_progress where user_id=learner;
  if not state.placed then raise exception 'Finish placement first'; end if;
  current_week := date_trunc('week',now() at time zone state.study_timezone)::date;
  select * into edition from learning_private.weekly_quizzes where user_id=learner and week_start=current_week;
  if edition.user_id is null or (edition.result is null and exists(
    select 1 from jsonb_array_elements(edition.questions) item
    where not exists(select 1 from learning_private.practice_candidates(least(150,state.current_step),item->>'kind') c
      where c.id=item->>'id' or lower(c.question->>'prompt')=lower(item->>'prompt')))) then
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
