begin;
insert into auth.users(id,email) values('d6000000-0000-4000-8000-000000000001','offline-one@example.test'),('d6000000-0000-4000-8000-000000000002','offline-two@example.test');
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
select id,'Offline test','both','both','Beginner','Master',90,30,false from auth.users where id::text like 'd6000000-%';
select set_config('request.jwt.claim.sub','d6000000-0000-4000-8000-000000000001',true);
do $$
declare today date:=learning_private.common_today(); result jsonb;
begin
 insert into learning_private.current_affairs_editions(day,status,questions) values(today-1,'ready','[]'::jsonb),(today,'ready','[]'::jsonb) on conflict(day) do update set status='ready',questions=excluded.questions;
 result:=public.offline_news_archive();
 if not exists(select 1 from jsonb_array_elements(result) q where q->>'day'=(today-1)::text) or exists(select 1 from jsonb_array_elements(result) q where q->>'day'=today::text) then raise exception 'Archive must exclude today';end if;
 if has_table_privilege('anon','public.offline_learning_activity','select') or has_table_privilege('authenticated','public.offline_learning_activity','update') then raise exception 'Offline permissions too broad'; end if;
end $$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
set local role authenticated;
insert into public.offline_learning_activity(user_id,activity_id,kind,label,score,total,completed_at)
values('d6000000-0000-4000-8000-000000000001','d6000000-0000-4000-8000-000000000003','grammar','test',8,10,now()) on conflict do nothing;
insert into public.offline_learning_activity(user_id,activity_id,kind,label,score,total,completed_at)
values('d6000000-0000-4000-8000-000000000001','d6000000-0000-4000-8000-000000000003','grammar','test',8,10,now()) on conflict do nothing;
do $$ begin
 if (select count(*) from public.offline_learning_activity)<>1 then raise exception 'Idempotency failed';end if;
 begin
 insert into public.offline_learning_activity(user_id,activity_id,kind,label,score,total,completed_at)
 values('d6000000-0000-4000-8000-000000000002','d6000000-0000-4000-8000-000000000004','grammar','test',8,10,now());
 raise exception 'Cross-account insert unexpectedly succeeded';
 exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','d6000000-0000-4000-8000-000000000002',true);
do $$ begin if exists(select 1 from public.offline_learning_activity) then raise exception 'Cross-account data leak';end if;end $$;
reset role;
rollback;
