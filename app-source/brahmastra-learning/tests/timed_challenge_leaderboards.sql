begin;
insert into auth.users(id,email) values
('d5000000-0000-4000-8000-000000000001','challenge-test-a@example.test'),
('d5000000-0000-4000-8000-000000000002','challenge-test-b@example.test'),
('d5000000-0000-4000-8000-000000000003','challenge-test-c@example.test');
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
select id,case when id::text like '%001' then 'Alpha' when id::text like '%002' then 'Beta' else 'Gamma' end,'both','both','Beginner','Master',90,30,id::text not like '%003'
from auth.users where id::text like 'd5000000-%';
select set_config('request.jwt.claim.sub','d5000000-0000-4000-8000-000000000001',true);
do $$
declare today date:=learning_private.common_today(); edition jsonb; first_open jsonb; second_open jsonb; result jsonb; i int;
begin
 select jsonb_agg(jsonb_build_object('id',n,'answer',0,'en',jsonb_build_object('question','Example '||n,'options',jsonb_build_array('A','B','C','D')),'hi',jsonb_build_object('question','Example '||n,'options',jsonb_build_array('A','B','C','D')),'explanationEn','Example','explanationHi','Example')) into edition from generate_series(1,10) n;
 insert into learning_private.current_affairs_editions(day,status,questions) values(today,'ready',edition) on conflict(day) do update set status='ready',questions=excluded.questions;
 first_open:=public.get_current_affairs();
 second_open:=public.get_current_affairs();
 if first_open#>>'{timing,startedAt}' is null or first_open#>>'{timing,startedAt}' is distinct from second_open#>>'{timing,startedAt}' then raise exception 'Timer missing or reset on reopen'; end if;
 if first_open#>'{questions,0,answer}' is not null then raise exception 'Answer leaked before selection'; end if;
 if has_function_privilege('anon','public.answer_current_affair_delta(date,integer,integer)','execute') then raise exception 'Anonymous delta access';end if;
 begin perform public.answer_current_affair_delta(today-1,1,0);raise exception 'Stale day accepted';exception when raise_exception then if sqlerrm='Stale day accepted' then raise;end if;end;
 for i in 1..10 loop
   result:=public.answer_current_affair_delta(today,i,case when i<=9 then 0 else 1 end);
   if result ? 'questions' or (result->>'answered_count')::integer<>i or (result#>>'{question,id}')::integer<>i then raise exception 'Delta response is incorrect';end if;
 end loop;
 result:=public.answer_current_affair_delta(today,10,0);
 if result#>>'{question,selected}'<>'1' or result->>'answered_count'<>'10' then raise exception 'Retry changed first answer';end if;
 if result#>>'{timing,finishedAt}' is null then raise exception 'Completion timer missing'; end if;
 if (select score from learning_private.timed_challenge_attempts where user_id=auth.uid() and day=today and kind='current_affairs') is distinct from 9 then raise exception 'Server score incorrect'; end if;
 insert into learning_private.timed_challenge_attempts(user_id,kind,day,started_at,finished_at,score,total) values
 ('d5000000-0000-4000-8000-000000000002','current_affairs',today,clock_timestamp()-interval '10 seconds',clock_timestamp(),10,10),
 ('d5000000-0000-4000-8000-000000000003','current_affairs',today,clock_timestamp()-interval '1 second',clock_timestamp(),10,10),
 ('d5000000-0000-4000-8000-000000000001','daily_quiz',today,clock_timestamp()-interval '15 seconds',clock_timestamp(),8,10);
 result:=public.get_challenge_leaderboard('current_affairs');
 if result#>>'{entries,0,name}' is distinct from 'Beta' or result#>>'{my_entry,position}' is distinct from '2' or jsonb_array_length(result->'entries')<>2 then raise exception 'Leaderboard ranking or opt-in failed'; end if;
 result:=public.get_challenge_leaderboard('daily_quiz');
 if result#>>'{my_entry,score}' is distinct from '8' or jsonb_array_length(result->'entries')<>1 then raise exception 'Quiz ranking not separate'; end if;
end $$;
rollback;
