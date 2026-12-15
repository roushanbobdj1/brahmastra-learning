begin;
insert into auth.users(id,email) values
('d8000000-0000-4000-8000-000000000001','mission-a@example.test'),
('d8000000-0000-4000-8000-000000000002','mission-b@example.test');
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
select id,'Mission test','both','both','Beginner','Master',90,30,false from auth.users where id::text like 'd8000000-%';
select set_config('request.jwt.claim.sub','d8000000-0000-4000-8000-000000000001',true);
do $$
declare today date:=learning_private.common_today(); result jsonb;
begin
  if has_function_privilege('anon','public.study_daily_missions()','execute') then raise exception 'Anonymous mission access';end if;
  insert into learning_private.current_affairs_editions(day,status,questions) values(today,'ready','[]'::jsonb) on conflict(day) do update set status='ready';
  insert into public.quiz_results(user_id,day,score,total,answers) values(auth.uid(),today,9,10,'{}'::jsonb);
  insert into learning_private.current_affairs_answers(user_id,day,question_id,selected)
    select auth.uid(),today,n,0 from generate_series(1,4) n;
  result:=public.study_daily_missions();
  if result->>'quiz_done' is distinct from 'true' or result->>'news_answered' is distinct from '4' or result->>'news_ready' is distinct from 'true' then raise exception 'Mission status incorrect: %',result;end if;
  if exists(select 1 from learning_private.timed_challenge_attempts where user_id=auth.uid()) then raise exception 'Read-only missions started timer';end if;
  perform set_config('request.jwt.claim.sub','d8000000-0000-4000-8000-000000000002',true);
  result:=public.study_daily_missions();
  if result->>'quiz_done' is distinct from 'false' or result->>'news_answered' is distinct from '0' then raise exception 'Another learner status leaked';end if;
end $$;
rollback;
