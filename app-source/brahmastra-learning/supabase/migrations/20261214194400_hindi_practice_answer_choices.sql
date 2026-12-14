begin;

-- Backfill the authored adjective choices in already deployed starter banks.
update learning_private.practice_bank b
set question=b.question || jsonb_build_object('options',jsonb_build_array('अच्छी','अच्छा','अच्छे'))
where b.question->>'type'='fill' and b.solution->>'value'='अच्छी'
  and b.question->>'prompt' like '%Missing word: % में एक ___ लड़की है।'
  and not (b.question ? 'options');

-- Meaning questions draw distractors from the same curated vocabulary set.
with lexicon_options as (
  select step_number,jsonb_agg(distinct solution->>'value') options
  from learning_private.practice_bank
  where source='curated-lexicon' and language='en' and question->>'type'='meaning'
    and solution->>'value' ~ '[ऀ-ॿ]'
  group by step_number
)
update learning_private.practice_bank b
set question=b.question || jsonb_build_object('options',l.options)
from lexicon_options l
where b.step_number=l.step_number and b.source='curated-lexicon' and b.language='en'
  and b.question->>'type'='meaning' and b.solution->>'value' ~ '[ऀ-ॿ]'
  and not (b.question ? 'options') and jsonb_array_length(l.options)>1;

-- Project choices onto existing attempts without rewriting their items or answers.
create function learning_private.public_practice_items(assigned jsonb, shuffle_key text)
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
    and x.item->>'type' in ('fill','meaning')
    and b.solution->>'value' ~ '[ऀ-ॿ]'
    and jsonb_typeof(b.question->'options')='array'
    and b.question->'options' <> '[]'::jsonb;
$$;
revoke all on function learning_private.public_practice_items(jsonb,text) from public,anon,authenticated;

create or replace function public.practice_overview()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  today date; latest learning_private.practice_attempts; placement learning_private.placement_attempts; refreshed jsonb; start_step integer;
begin
  perform learning_private.require_learner(learner);
  select * into plan from public.learning_plans where user_id=learner;
  insert into learning_private.practice_progress(user_id,placed,current_step,study_timezone)
    values (learner,plan.start_level='Beginner',learning_private.step_for_level(plan.start_level),
      coalesce((select timezone from public.profiles where user_id=learner),'Asia/Kolkata'))
    on conflict (user_id) do nothing;
  select * into state from learning_private.practice_progress where user_id=learner;
  today := (now() at time zone state.study_timezone)::date;
  select * into placement from learning_private.placement_attempts where user_id=learner;
  select * into latest from learning_private.practice_attempts where user_id=learner and
      ((finished_at is null and step_number=state.current_step)
        or (finished_at at time zone state.study_timezone)::date=today)
    order by (finished_at is null) desc,coalesce(finished_at,created_at) desc,study_day desc,attempt_number desc,id desc limit 1 for update;
  if latest.id is not null and latest.finished_at is null then
    refreshed := learning_private.refresh_practice_items(learner,latest.step_number,latest.items,latest.answers);
    if refreshed is distinct from latest.items then
      update learning_private.practice_attempts set items=refreshed where id=latest.id returning * into latest;
    end if;
  end if;
  start_step := learning_private.step_for_level(coalesce(placement.result_level,'Beginner'));
  return jsonb_build_object('placed',state.placed,'step',state.current_step,
    'level',learning_private.level_for_step(state.current_step),'today',today,
    'last_advanced',state.last_advanced,
    'learning_day',least(151-start_step,greatest(1,state.current_step-start_step+1)),
    'completed_days',greatest(0,state.current_step-start_step),
    'placement',case when placement.user_id is null then null else jsonb_build_object(
      'items',learning_private.public_practice_items(placement.items,placement.user_id::text),
      'answers',placement.answers,'score',placement.score,'result_level',placement.result_level) end,
    'attempt',case when latest.id is null then null else jsonb_build_object(
      'id',latest.id,'step',latest.step_number,'started_on',latest.study_day,
      'items',learning_private.public_practice_items(latest.items,latest.id::text),'answers',latest.answers,
      'score',latest.score,'passed',latest.passed,'finished',latest.finished_at is not null) end);
end;
$$;

commit;
