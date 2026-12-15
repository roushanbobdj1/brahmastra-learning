-- Send only the graded question instead of the entire bilingual edition on every answer.
-- Existing RPC remains available for older installed clients. All grading stays server-side.
create function public.answer_current_affair_delta(edition_day date, question_id integer, selected_option integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); today date:=learning_private.common_today(); item jsonb; chosen integer; answered integer;
begin
 perform learning_private.require_learner(learner);
 if edition_day is distinct from today then raise exception 'A new news edition is available. Refresh to open today''s questions.'; end if;
 if question_id is null or question_id not between 1 and 10 or selected_option is null or selected_option not between 0 and 3 then raise exception 'Invalid answer'; end if;
 select q.value into item from learning_private.current_affairs_editions e
 cross join lateral jsonb_array_elements(e.questions) q(value)
 where e.day=today and e.status='ready' and (q.value->>'id')::integer=question_id;
 if item is null then raise exception 'Question unavailable';end if;
 insert into learning_private.current_affairs_answers(user_id,day,question_id,selected)
 values(learner,today,question_id,selected_option) on conflict do nothing;
 select a.selected into chosen from learning_private.current_affairs_answers a
 where a.user_id=learner and a.day=today and a.question_id=answer_current_affair_delta.question_id;
 select count(*) into answered from learning_private.current_affairs_answers a where a.user_id=learner and a.day=today;
 return jsonb_build_object('day',today,'question',item||jsonb_build_object('selected',chosen),
   'answered_count',answered,'timing',learning_private.challenge_timing(learner,'current_affairs',today));
end $$;
revoke all on function public.answer_current_affair_delta(date,integer,integer) from public,anon;
grant execute on function public.answer_current_affair_delta(date,integer,integer) to authenticated;
