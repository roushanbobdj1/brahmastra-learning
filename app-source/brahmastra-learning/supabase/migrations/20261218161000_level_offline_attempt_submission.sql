-- Applied to production as 20261218080748; source order follows level schema.
-- A downloaded official attempt is graded only by the server, never by device-supplied scores.
create or replace function public.submit_offline_level(attempt_id uuid, picks jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); a learning_private.level_attempts; item jsonb; qid text; prior_finished boolean; next_state jsonb;
begin
 perform learning_private.require_level_path(learner);
 select * into a from learning_private.level_attempts where id=attempt_id and user_id=learner for update;
 if not found then raise exception 'Attempt not found';end if;
 prior_finished:=a.finished_at is not null;
 if not prior_finished then
   if jsonb_typeof(picks) is distinct from 'object' or pg_column_size(picks)>210000 then raise exception 'Invalid saved answers';end if;
   if exists(select 1 from jsonb_object_keys(picks) key where not exists(select 1 from jsonb_array_elements(a.items) item2 where item2->>'id'=key)) then raise exception 'Question not assigned';end if;
   for item in select jsonb_array_elements(a.items) loop
     qid:=item->>'id';
     if not (a.answers ? qid) then
       if not (picks ? qid) or picks->qid='null'::jsonb then raise exception 'Answer every remaining question';end if;
       perform public.answer_level(attempt_id,qid,jsonb_build_object('value',picks->qid));
     end if;
   end loop;
   next_state:=public.submit_level(attempt_id);
   select * into a from learning_private.level_attempts where id=attempt_id and user_id=learner;
 end if;
 return jsonb_build_object('level',a.level_number,'score',a.score,'total',jsonb_array_length(a.items),'passed',a.passed,'alreadyFinished',prior_finished);
end$$;
revoke all on function public.submit_offline_level(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.submit_offline_level(uuid,jsonb) to authenticated;
