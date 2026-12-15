begin;
insert into auth.users(id,email)
select ('d7000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'rank-page-'||n||'@example.test'
from generate_series(1,106) n;
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
select id,'Player '||right(id::text,3),'both','both','Beginner','Master',90,30,right(id::text,3)<>'106'
from auth.users where id::text like 'd7000000-%';
select set_config('request.jwt.claim.sub','d7000000-0000-4000-8000-000000000105',true);
do $$
declare today date:=learning_private.common_today(); result jsonb; now_at timestamptz:=clock_timestamp();
begin
 insert into learning_private.timed_challenge_attempts(user_id,kind,day,started_at,finished_at,score,total)
 select id,'daily_quiz',today,now_at-make_interval(secs=>right(id::text,3)::int),now_at,
 case when right(id::text,3)='105' then 8 else 10 end,10
 from auth.users where id::text like 'd7000000-%';
 insert into learning_private.timed_challenge_attempts(user_id,kind,day,started_at,finished_at,score,total)
 values(auth.uid(),'current_affairs',today,now_at-interval '30 seconds',now_at,7,10),
 ('d7000000-0000-4000-8000-000000000106','daily_quiz',today-1,now_at-interval '1 second',now_at,10,10);
 result:=public.get_challenge_leaderboard_page('daily_quiz',0,0);
 if (result->>'total_count')::int<>105 or jsonb_array_length(result->'top')<>3 or jsonb_array_length(result->'entries')<>0 then raise exception 'Top-three preview or count incorrect'; end if;
 if result#>>'{top,0,name}' is distinct from 'Player 001' or result#>>'{top,2,name}' is distinct from 'Player 003' then raise exception 'Podium rank order incorrect';end if;
 if result#>>'{my_entry,position}' is distinct from '105' or result->>'my_row' is distinct from '105' then raise exception 'Personal rank beyond 100 missing';end if;
 result:=public.get_challenge_leaderboard_page('daily_quiz',100,25);
 if jsonb_array_length(result->'entries')<>5 or result#>>'{entries,4,mine}' is distinct from 'true' or result#>>'{entries,4,score}' is distinct from '8' then raise exception 'Last page or personal highlight missing';end if;
 result:=public.get_challenge_leaderboard_page('current_affairs',0,25);
 if result->>'total_count' is distinct from '1' or result#>>'{my_entry,position}' is distinct from '1' or result#>>'{entries,0,score}' is distinct from '7' then raise exception 'Current Affairs ranks mixed with daily quiz';end if;
 if has_function_privilege('anon','public.get_challenge_leaderboard_page(text,integer,integer)','execute') then raise exception 'Anonymous access granted';end if;
end $$;
rollback;
