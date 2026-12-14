begin;

-- Each English prompt uses other Hindi sentences from its curated vocabulary set.
with translation_options as (
  select step_number,jsonb_agg(distinct solution->>'value') options
  from learning_private.practice_bank
  where source='curated-lexicon' and language='en' and question->>'type'='translation'
    and solution->>'value' ~ '[ऀ-ॿ]'
  group by step_number
)
update learning_private.practice_bank b
set question=b.question || jsonb_build_object('options',t.options)
from translation_options t
where b.step_number=t.step_number and b.source='curated-lexicon' and b.language='en'
  and b.question->>'type'='translation' and b.solution->>'value' ~ '[ऀ-ॿ]'
  and not (b.question ? 'options') and jsonb_array_length(t.options)>1;

-- Bring back only Hindi-target translations that can be answered by tapping.
create function learning_private.practice_translation_requires_hindi_typing(question jsonb, solution jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case
    when not learning_private.practice_translates_into_hindi(question,solution) then false
    when coalesce(solution->>'value','') !~ '[ऀ-ॿ]'
      or jsonb_typeof(question->'options') is distinct from 'array' then true
    else (
      select count(*) < 2 or count(distinct value) <> count(*)
        or count(*) filter (where value !~ '[ऀ-ॿ]') > 0
        or count(*) filter (where learning_private.grade_item(solution,jsonb_build_object('value',value))) <> 1
      from jsonb_array_elements_text(question->'options')
    )
  end;
$$;
revoke all on function learning_private.practice_translation_requires_hindi_typing(jsonb,jsonb) from public,anon,authenticated;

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
      and not learning_private.practice_translation_requires_hindi_typing(p.question, p.solution)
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
  lang text; pool jsonb; assigned_solution jsonb; saved_options jsonb;
begin
  select jsonb_agg(to_jsonb(c)) into pool from (
    select * from learning_private.practice_candidates(step_key,'en')
    union all select * from learning_private.practice_candidates(step_key,'hi')
  ) c;
  for item, assigned_solution, saved_options in
    select x.value, b.solution, b.question->'options'
    from jsonb_array_elements(assigned) with ordinality x(value, position)
    left join learning_private.practice_bank b
      on x.value->>'type'='translation' and b.id=x.value->>'id'
    order by x.position
  loop
    lang := item->>'language';
    if answered ? (item->>'id') or (
      not learning_private.practice_translation_requires_hindi_typing(
        item || jsonb_build_object('options',saved_options), assigned_solution)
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

create or replace function learning_private.public_practice_items(assigned jsonb, shuffle_key text)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(
    learning_private.public_item(x.item) ||
    case when b.id is null then '{}'::jsonb else jsonb_build_object('options',(
      select jsonb_agg(option order by md5(shuffle_key || ':' || b.id || ':' || option),option)
      from jsonb_array_elements_text(b.question->'options') option
    )) end
    order by x.ord),'[]'::jsonb)
  from jsonb_array_elements(assigned) with ordinality x(item,ord)
  left join learning_private.practice_bank b on b.id=x.item->>'id'
    and x.item->>'type' in ('fill','meaning','translation')
    and not learning_private.practice_translation_requires_hindi_typing(b.question, b.solution)
    and b.solution->>'value' ~ '[ऀ-ॿ]'
    and jsonb_typeof(b.question->'options')='array'
    and b.question->'options' <> '[]'::jsonb;
$$;

commit;
