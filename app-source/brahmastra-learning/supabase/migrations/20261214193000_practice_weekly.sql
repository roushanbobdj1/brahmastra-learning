begin;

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
  if edition.user_id is null then
    en_count := case when plan.language='both' then 15 when plan.language='en' then 30 else 0 end;
    hi_count := 30-en_count;
    with picked as (
      (select id,question,solution,language from learning_private.practice_bank
        where published and language='en' and question->>'type'='mcq'
          and step_number between greatest(1,least(150,state.current_step)-3) and least(150,state.current_step)
        order by md5(current_week::text || ':' || id) limit en_count)
      union all
      (select id,question,solution,language from learning_private.practice_bank
        where published and language='hi' and question->>'type'='mcq'
          and step_number between greatest(1,least(150,state.current_step)-3) and least(150,state.current_step)
        order by md5(current_week::text || ':' || id) limit hi_count)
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
      values(learner,current_week,selected) on conflict do nothing;
    select * into edition from learning_private.weekly_quizzes where user_id=learner and week_start=current_week;
  end if;
  return jsonb_build_object('day',current_week,
    'questions',(select jsonb_agg(item-'answer'-'explanation' order by ord)
      from jsonb_array_elements(edition.questions) with ordinality x(item,ord)),
    'result',edition.result);
end;
$$;

revoke execute on function public.get_weekly_quiz(text) from public,anon;
grant execute on function public.get_weekly_quiz(text) to authenticated;
commit;
