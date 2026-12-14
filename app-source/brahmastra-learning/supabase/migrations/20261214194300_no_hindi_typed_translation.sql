begin;

-- Detect the answer language independently of the prompt language.
create function learning_private.practice_translates_into_hindi(question jsonb, solution jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(question->>'type'='translation' and (
    coalesce(solution->>'value','') ~ '[ऀ-ॿ]'
    or coalesce(solution->>'variants','') ~ '[ऀ-ॿ]'
    or coalesce(question->>'prompt','') ~* 'translate (into |to )hindi|हिंदी में अनुवाद|हिन्दी में अनुवाद'
  ),false);
$$;
revoke all on function learning_private.practice_translates_into_hindi(jsonb,jsonb) from public,anon,authenticated;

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
      and not learning_private.practice_translates_into_hindi(p.question, p.solution)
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
  lang text; pool jsonb; assigned_solution jsonb;
begin
  select jsonb_agg(to_jsonb(c)) into pool from (
    select * from learning_private.practice_candidates(step_key,'en')
    union all select * from learning_private.practice_candidates(step_key,'hi')
  ) c;
  for item, assigned_solution in
    select x.value, b.solution
    from jsonb_array_elements(assigned) with ordinality x(value, position)
    left join learning_private.practice_bank b
      on x.value->>'type'='translation' and b.id=x.value->>'id'
    order by x.position
  loop
    lang := item->>'language';
    if answered ? (item->>'id') or (
      not learning_private.practice_translates_into_hindi(item, assigned_solution)
      and exists(select 1 from jsonb_array_elements(pool) c
        where c->>'id'=item->>'id' or lower(c->'question'->>'prompt')=lower(item->>'prompt'))
    ) then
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

commit;
