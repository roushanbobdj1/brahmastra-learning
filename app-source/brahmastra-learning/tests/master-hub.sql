begin;
insert into auth.users(id,email) values('ec000000-0000-4000-8000-000000000001','master-one@example.test'),('ec000000-0000-4000-8000-000000000002','master-two@example.test'),('ec000000-0000-4000-8000-000000000003','master-locked@example.test');
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
select id,'Master Learner','both','both','Beginner','Master',90,20,false from auth.users where id::text like 'ec000000-%';
insert into learning_private.practice_progress(user_id,placed,current_step,study_timezone) values
 ('ec000000-0000-4000-8000-000000000001',true,151,'Asia/Kolkata'),
 ('ec000000-0000-4000-8000-000000000002',true,151,'Asia/Kolkata'),
 ('ec000000-0000-4000-8000-000000000003',true,2,'Asia/Kolkata');
-- Synthetic completed history: each assigned step has a server-recorded pass.
insert into learning_private.practice_attempts(user_id,study_day,step_number,attempt_number,items,answers,total,score,passed,finished_at)
select u.id,learning_private.common_today()-1,s,s,'[]','{}',10,8,true,now()-interval '1 day'
from auth.users u cross join generate_series(1,150) s where u.id::text in ('ec000000-0000-4000-8000-000000000001','ec000000-0000-4000-8000-000000000002');
select set_config('request.jwt.claim.sub','ec000000-0000-4000-8000-000000000003',true);
do $$ begin
 begin perform public.begin_master_practice('daily',150);raise exception 'Locked student got access';
 exception when raise_exception then if sqlerrm='Locked student got access' then raise;end if;end;
 begin perform public.issue_master_certificate();raise exception 'Locked certificate issued';
 exception when raise_exception then if sqlerrm='Locked certificate issued' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','ec000000-0000-4000-8000-000000000001',true);
do $$
declare a jsonb; cert jsonb; item jsonb; aid uuid; revision_id uuid; mode text; correct jsonb; f jsonb; t integer;
begin
 cert:=public.issue_master_certificate();
 if cert->>'passed_steps'<>'150' or cert->>'assigned_start'<>'1' or cert ? 'user_id' then raise exception 'Invalid certificate';end if;
 if public.issue_master_certificate() is distinct from cert then raise exception 'Certificate changed on reissue';end if;
 foreach mode in array array['daily','challenge','revision'] loop
   a:=public.begin_master_practice(mode,10);aid:=(a->>'id')::uuid;
   t:=case when mode='challenge' then 20 else 10 end;
   if jsonb_array_length(a->'items')<>t or (select count(distinct i->>'id') from jsonb_array_elements(a->'items') i)<>t then raise exception 'Bad question count';end if;
   if a ? 'answer_key' or exists(select 1 from jsonb_array_elements(a->'items') i where i ? 'solution' or i ? 'explanation' or i ? 'answer') then raise exception 'Answer leak';end if;
   if public.begin_master_practice(mode,10) is distinct from a then raise exception 'Resume unstable';end if;
   begin perform public.finish_master_practice(aid);raise exception 'Incomplete attempt finished';
   exception when raise_exception then if sqlerrm='Incomplete attempt finished' then raise;end if;end;
   for item in select value from jsonb_array_elements(a->'items') loop
     select answer_key->(item->>'id')->'solution'->'value' into correct from learning_private.master_attempts where id=aid;
     f:=public.answer_master_practice(aid,item->>'id',jsonb_build_object('value',correct));
     if f->>'correct'<>'true' then raise exception 'Grading broken';end if;
     if public.answer_master_practice(aid,item->>'id','{"value":"__wrong__"}') is distinct from f then raise exception 'First answer changed';end if;
   end loop;
   a:=public.finish_master_practice(aid);
   if a->>'score'<>t::text or a->>'passed'<>'true' or a->>'finished'<>'true' then raise exception 'Finish failed';end if;
   if public.finish_master_practice(aid) is distinct from a then raise exception 'Finish not idempotent';end if;
   if mode<>'revision' and public.begin_master_practice(mode,150) is distinct from a then raise exception 'Period limit bypassed';end if;
   if mode='revision' then revision_id:=aid;end if;
 end loop;
 a:=public.begin_master_practice('revision',10);
 if a->>'id'=revision_id::text or (select count(*) from learning_private.master_attempts where user_id=auth.uid() and kind='revision' and level_end=10)<>1 then raise exception 'Revision could not repeat or was not bounded';end if;
 if public.study_master_hub()#>>'{certificate,certificate_id}' is distinct from cert->>'certificate_id' or jsonb_array_length(public.study_master_hub()->'recent')<>2 then raise exception 'Hub status incorrect';end if;
 if (select current_step from learning_private.practice_progress where user_id=auth.uid())<>151 or (select count(*) from learning_private.practice_attempts where user_id=auth.uid())<>150 then raise exception 'Core progress changed';end if;
 perform set_config('request.jwt.claim.sub','ec000000-0000-4000-8000-000000000002',true);
 if public.study_master_hub()->'certificate'<>'null'::jsonb or public.study_master_hub()->'daily'<>'null'::jsonb then raise exception 'Cross-account hub leakage';end if;
 begin perform public.finish_master_practice(aid);raise exception 'Cross-account finish';
 exception when raise_exception then if sqlerrm='Cross-account finish' then raise;end if;end;
 if has_function_privilege('anon','public.study_master_hub()','execute') or has_function_privilege('authenticated','learning_private.require_master(uuid)','execute') or has_table_privilege('authenticated','learning_private.master_attempts','select') then raise exception 'Unexpected privilege';end if;
end $$;
rollback;
