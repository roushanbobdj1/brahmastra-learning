-- Keep legacy progress and attempts intact if the retired bank cannot supply safe replacements.
CREATE OR REPLACE FUNCTION public.practice_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  today date; latest learning_private.practice_attempts; placement learning_private.placement_attempts; refreshed jsonb; start_step integer; bank_rev bigint; replacement_pending boolean := false;
begin
  perform learning_private.require_learner(learner);
  select * into plan from public.learning_plans where user_id=learner;
  select * into state from learning_private.practice_progress where user_id=learner;
  if state.user_id is null then
  insert into learning_private.practice_progress(user_id,placed,current_step,study_timezone)
    values (learner,plan.start_level='Beginner',learning_private.step_for_level(plan.start_level),
      coalesce((select timezone from public.profiles where user_id=learner),'Asia/Kolkata'))
    on conflict (user_id) do nothing;
  select * into state from learning_private.practice_progress where user_id=learner;
  end if;
  today := (now() at time zone state.study_timezone)::date;
  select * into placement from learning_private.placement_attempts where user_id=learner;
  select * into latest from learning_private.practice_attempts where user_id=learner and
      ((finished_at is null and step_number=state.current_step)
        or (finished_at >= (today::timestamp at time zone state.study_timezone)
          and finished_at < ((today+1)::timestamp at time zone state.study_timezone)))
    order by (finished_at is null) desc,coalesce(finished_at,created_at) desc,study_day desc,attempt_number desc,id desc limit 1 for update;
  if latest.id is not null and latest.finished_at is null and not latest.mastery then
    select version into bank_rev from learning_private.practice_bank_revision where singleton;
    if latest.bank_revision is distinct from bank_rev then
      begin
        refreshed := learning_private.refresh_practice_items(learner,latest.step_number,latest.items,latest.answers);
        update learning_private.practice_attempts set items=refreshed,bank_revision=bank_rev where id=latest.id returning * into latest;
      exception when raise_exception then
        if sqlerrm <> 'Level-safe replacement bank is incomplete' then raise; end if;
        -- Keep the saved attempt intact and never serve unavailable/unsafe items.
        replacement_pending := true;
      end;
    end if;
  end if;
  start_step := learning_private.step_for_level(coalesce(placement.result_level,'Beginner'));
  return jsonb_build_object('placed',state.placed,'step',state.current_step,
    'level',learning_private.level_for_step(state.current_step),'today',today,
    'last_advanced',state.last_advanced,
    'pace',learning_private.practice_pace(learner,plan.minutes,state,today),
    'learning_day',least(151-start_step,greatest(1,state.current_step-start_step+1)),
    'completed_days',greatest(0,state.current_step-start_step),
    'placement',case when placement.user_id is null then null else jsonb_build_object(
      'items',learning_private.public_practice_items(placement.items,placement.user_id::text),
      'answers',placement.answers,'score',placement.score,'result_level',placement.result_level) end,
    'replacement_pending',replacement_pending,
    'attempt',case when replacement_pending or latest.id is null then null else jsonb_build_object(
      'id',latest.id,'step',latest.step_number,'started_on',latest.study_day,'mastery',latest.mastery,
      'items',learning_private.public_practice_items(latest.items,latest.id::text),'answers',latest.answers,
      'score',latest.score,'passed',latest.passed,'finished',latest.finished_at is not null) end);
end;
$function$
;
