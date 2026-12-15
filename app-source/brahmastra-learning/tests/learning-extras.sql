begin;
insert into auth.users(id,email) values('d9000000-0000-4000-8000-000000000001','extra-a@example.test'),('d9000000-0000-4000-8000-000000000002','extra-b@example.test');
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
select id,'Extra test','both','both','Beginner','Master',90,30,false from auth.users where id::text like 'd9000000-%';
select set_config('request.jwt.claim.sub','d9000000-0000-4000-8000-000000000001',true);
do $$
declare today date:=learning_private.common_today(); items jsonb; result jsonb; revision_key text; attempt uuid;
begin
 items:='[{"id":"example","kind":"en","prompt":"Choose the verb","options":["go","book","sun","table"],"answer":0,"explanation":"Go is a verb."}]'::jsonb;
 insert into learning_private.daily_quiz(user_id,day,questions) values(auth.uid(),today-1,items),(auth.uid(),today,items);
 insert into public.quiz_results(user_id,day,score,total,answers) values(auth.uid(),today-1,0,1,'{"example":{"selected":1,"correct":0,"explanation":"Go is a verb."}}'),(auth.uid(),today,0,1,'{"example":{"selected":1,"correct":0,"explanation":"Go is a verb."}}');
 result:=public.study_revision_items();
 if jsonb_array_length(result)<>1 or result#>>'{0,solution}'<>'go' or result#>>'{0,day}'<>(today-1)::text then raise exception 'Revision filtering failed: %',result;end if;
 revision_key:=result#>>'{0,key}';
 perform public.study_mark_revision(revision_key,true);
 perform public.study_mark_revision(revision_key,true);
 if public.study_achievement_counts()->>'revision'<>'1' or public.study_revision_items()#>>'{0,reviewed}'<>'true' then raise exception 'Revision badge or acknowledgement failed';end if;
 perform set_config('request.jwt.claim.sub','d9000000-0000-4000-8000-000000000002',true);
 if jsonb_array_length(public.study_revision_items())<>0 or public.study_achievement_counts()->>'revision'<>'0' then raise exception 'Cross-account revision leak';end if;
 begin perform public.study_mark_revision(revision_key,true);raise exception 'Foreign revision accepted';exception when raise_exception then if sqlerrm='Foreign revision accepted' then raise;end if;end;
 if has_function_privilege('authenticated','public.reserve_speaking_lab(uuid,text,text)','execute') or has_function_privilege('anon','public.study_revision_items()','execute') then raise exception 'Public permissions too broad';end if;
 perform set_config('request.jwt.claim.role','service_role',true);
 attempt:=public.reserve_speaking_lab(auth.uid(),'en','routine');
 if attempt is null or public.reserve_speaking_lab(auth.uid(),'en','routine') is not null then raise exception 'Speaking throttle failed';end if;
 perform public.finish_speaking_lab(auth.uid(),attempt);
 if public.study_achievement_counts()->>'speaking'<>'1' then raise exception 'Speaking badge did not count';end if;
end $$;
rollback;
