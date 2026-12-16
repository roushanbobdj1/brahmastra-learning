begin;

CREATE OR REPLACE FUNCTION learning_private.practice_candidates(step_key integer, lang_key text)
 RETURNS TABLE(id text, question jsonb, solution jsonb, source text, curriculum_day integer, skill text)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  target_level text := learning_private.level_for_step(step_key);
  first_step integer := greatest(learning_private.step_for_level(target_level),step_key-3);
  last_curriculum_day integer := learning_private.practice_day_limit(step_key);
begin
  return query with positioned as (
    select b.*,
      case when b.source='fundamentals' then 0
        when b.id ~ '^starter-[0-9]+-(en|hi)-[bfiam]-[0-9]+-[0-9]+$'
          then substring(b.id from '^starter-[0-9]+-(?:en|hi)-[bfiam]-([0-9]+)-')::integer
        when b.source='curated-lexicon' then 15
        when b.question->>'policy_version' in ('2','3') and b.question->>'curriculum_day' ~ '^[0-9]{1,2}$'
          then (b.question->>'curriculum_day')::integer end as day_number
    from learning_private.practice_bank b
    where b.published and b.language=lang_key and
      (b.step_number between first_step and step_key
        or (step_key between 1 and 10 and b.source='fundamentals'))
  ), eligible as materialized (
    select p.*, md5(lower(p.question->>'prompt')) as fingerprint, coalesce(nullif(p.question->>'skill',''),p.language || ':' ||
      target_level || ':' || p.day_number) as skill_key
    from positioned p
    where not (step_key=1 and lang_key='hi' and p.source<>'fundamentals' and p.question->>'policy_version' is distinct from '3')
      and case when p.question->>'type'='translation'
        then not learning_private.practice_translation_requires_hindi_typing(p.question,p.solution)
        else true end
      and p.day_number between 0 and last_curriculum_day
      and (step_key>10 or (p.source<>'curated-lexicon'
        and (p.source<>'gemini' or p.question->>'reviewed'='true')
        and (step_key>2 or p.question->>'type'='mcq')))
  ), quality as materialized (
    -- Compute the pool-wide thresholds once even when row estimates are low.
    select count(distinct e0.fingerprint) filter(where e0.question->>'policy_version'='3') as total,
      count(distinct e0.fingerprint) filter(where e0.question->>'policy_version'='3' and e0.question->>'type'='mcq') as mcqs
    from eligible e0
  )
  select distinct on (e.fingerprint) e.id,
    e.question || jsonb_build_object('skill',e.skill_key,'curriculum_day',e.day_number),
    e.solution,e.source,e.day_number,e.skill_key
  from eligible e cross join quality q
  where q.total<60 or q.mcqs<30
    or (coalesce(e.question->>'format','')<>'paired' and e.source<>'fundamentals')
  order by e.fingerprint,e.id;
end;
$function$;

commit;
