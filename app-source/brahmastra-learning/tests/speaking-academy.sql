begin;
insert into auth.users(id,email) values('da000000-0000-4000-8000-000000000001','academy-a@example.test'),('da000000-0000-4000-8000-000000000002','academy-b@example.test');
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
select id,'Academy test','both','both','Beginner','Master',90,30,false from auth.users where id::text like 'da000000-%';
select set_config('request.jwt.claim.sub','da000000-0000-4000-8000-000000000001',true);
do $$
declare learner uuid:=auth.uid(); attempt uuid; result jsonb;
begin
 perform public.study_mark_speaking_practice('hi','master-check');
 perform public.study_mark_speaking_practice('hi','master-check');
 result:=public.study_speaking_academy();
 if jsonb_array_length(result->'practiced')<>1 or jsonb_array_length(result->'coached')<>0 then raise exception 'Self practice idempotency';end if;
 begin perform public.study_mark_speaking_practice('hi','not-a-lesson');raise exception 'Invalid topic accepted';exception when check_violation then null;end;
 if has_function_privilege('anon','public.study_speaking_academy()','execute') or has_function_privilege('authenticated','public.finish_speaking_academy(uuid,uuid,text,text,text)','execute') then raise exception 'Permissions too broad';end if;
 perform set_config('request.jwt.claim.role','service_role',true);
 attempt:=public.reserve_speaking_lab(learner,'hi','master-check');
 if attempt is null then raise exception 'New lesson not reservable';end if;
 perform public.finish_speaking_academy(learner,attempt,'good','practice','good');
 result:=public.study_speaking_academy();
 if result#>>'{history,0,grammar}' is distinct from 'good' or jsonb_array_length(result->'coached')<>1 or result->>'used'<>'1' then raise exception 'History not saved';end if;
 perform set_config('request.jwt.claim.sub','da000000-0000-4000-8000-000000000002',true);
 if jsonb_array_length(public.study_speaking_academy()->'practiced')<>0 or jsonb_array_length(public.study_speaking_academy()->'history')<>0 then raise exception 'Cross-user history leak';end if;
end $$;
rollback;
