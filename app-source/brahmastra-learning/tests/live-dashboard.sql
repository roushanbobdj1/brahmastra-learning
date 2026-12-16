begin;
insert into auth.users(id,email) values('ed000000-0000-4000-8000-000000000001','live-one@example.test'),('ed000000-0000-4000-8000-000000000002','live-two@example.test'),('ed000000-0000-4000-8000-000000000003','live-admin@example.test');
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
select id,'Live test','both','both','Beginner','Master',90,20,false from auth.users where id in ('ed000000-0000-4000-8000-000000000001','ed000000-0000-4000-8000-000000000002');
insert into learning_private.content_admins(user_id) values('ed000000-0000-4000-8000-000000000003');
do $$
declare before_count integer; learner uuid:='ed000000-0000-4000-8000-000000000001'; second uuid:='ed000000-0000-4000-8000-000000000002'; admin uuid:='ed000000-0000-4000-8000-000000000003'; first_seen timestamptz; signal_version bigint;
begin
 perform set_config('request.jwt.claim.sub',admin::text,true);before_count:=public.admin_online_learners();
 perform set_config('request.jwt.claim.sub',learner::text,true);perform public.app_presence_heartbeat();
 select last_seen into first_seen from learning_private.app_online_presence where user_id=learner;
 perform public.app_presence_heartbeat();
 if (select last_seen from learning_private.app_online_presence where user_id=learner) is distinct from first_seen then raise exception 'Duplicate tab heartbeat not throttled';end if;
 begin perform public.admin_online_learners();raise exception 'Nonadmin accessed online count';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',second::text,true);perform public.app_presence_heartbeat();
 perform set_config('request.jwt.claim.sub',admin::text,true);
 if public.admin_online_learners()<>before_count+2 then raise exception 'Unique online count incorrect';end if;
 update learning_private.app_online_presence set last_seen=now()-interval '3 minutes' where user_id=second;
 if public.admin_online_learners()<>before_count+2 then raise exception 'Presence expired before 5 minutes';end if;
 update learning_private.app_online_presence set last_seen=now()-interval '6 minutes' where user_id=second;
 if public.admin_online_learners()<>before_count+1 then raise exception 'Expired presence counted';end if;
 if has_table_privilege('authenticated','learning_private.app_online_presence','select') or has_table_privilege('authenticated','public.app_live_signals','insert') or has_function_privilege('authenticated','learning_private.live_signal(text,uuid,text)','execute') or has_function_privilege('anon','public.admin_online_learners()','execute') then raise exception 'Live data privilege leak';end if;
 select version into signal_version from public.app_live_signals where owner_id=learner;
 if signal_version is null then raise exception 'Expected private signal missing';end if;
 update public.learning_plans set minutes=30 where user_id=learner;
 if (select version from public.app_live_signals where owner_id=learner)<=signal_version then raise exception 'Plan change signal missing';end if;
end $$;
select set_config('request.jwt.claim.sub','ed000000-0000-4000-8000-000000000002',true);
set local role authenticated;
do $$ begin
 if exists(select 1 from public.app_live_signals where owner_id='ed000000-0000-4000-8000-000000000001' or scope='admin') then raise exception 'Private signal leak';end if;
 if not exists(select 1 from public.app_live_signals where owner_id=auth.uid()) or not exists(select 1 from public.app_live_signals where scope='content') then raise exception 'Own or shared signal denied';end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub','ed000000-0000-4000-8000-000000000003',true);
set local role authenticated;
do $$ begin if not exists(select 1 from public.app_live_signals where scope='admin') or not exists(select 1 from public.app_live_signals where owner_id='ed000000-0000-4000-8000-000000000001') then raise exception 'Admin realtime denied';end if;end $$;
reset role;
rollback;
