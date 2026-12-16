begin;
insert into auth.users(id,email) values('ec000000-0000-4000-8000-000000000001','scale-learner@example.test'),('ec000000-0000-4000-8000-000000000002','scale-admin@example.test');
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
values('ec000000-0000-4000-8000-000000000001','Scale test','both','both','Beginner','Master',90,20,false);
insert into learning_private.content_admins(user_id) values('ec000000-0000-4000-8000-000000000002');
do $$
declare learner uuid:='ec000000-0000-4000-8000-000000000001'; state jsonb; resumed jsonb; aid uuid; rev bigint; old_rev bigint; picked text;
begin
 perform set_config('request.jwt.claim.sub',learner::text,true);
 state:=public.begin_practice();
 aid:=(state->'attempt'->>'id')::uuid;
 if jsonb_array_length(state->'attempt'->'items')<>10 then raise exception 'Wrong question count';end if;
 select bank_revision into old_rev from learning_private.practice_attempts where id=aid;
 select version into rev from learning_private.practice_bank_revision where singleton;
 if old_rev is distinct from rev then raise exception 'New attempt not stamped';end if;
 resumed:=public.practice_overview();
 if resumed->'attempt'->'items' is distinct from state->'attempt'->'items' then raise exception 'Unchanged bank should preserve attempt';end if;
 picked:=state->'attempt'->'items'->0->>'id';
 update learning_private.practice_bank set question=question where id=picked;
 select version into rev from learning_private.practice_bank_revision where singleton;
 if rev<=old_rev then raise exception 'Bank version did not advance';end if;
 resumed:=public.practice_overview();
 if (select bank_revision from learning_private.practice_attempts where id=aid) is distinct from rev then raise exception 'Resume did not validate changed bank';end if;
 perform learning_private.admit_learning_request(learner,'test',2);
 perform learning_private.admit_learning_request(learner,'test',2);
 begin perform learning_private.admit_learning_request(learner,'test',2);raise exception 'Rate limit not enforced';exception when sqlstate 'PT429' then null;end;
 if has_function_privilege('anon','public.admin_backend_health()','execute') or has_table_privilege('authenticated','learning_private.learning_request_limits','select') or has_function_privilege('authenticated','learning_private.admit_learning_request(uuid,text,integer)','execute') then raise exception 'Internal backend permissions leaked';end if;
 begin perform public.admin_backend_health();raise exception 'Learner accessed admin health';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','ec000000-0000-4000-8000-000000000002',true);
 perform public.admin_backend_health();
end $$;
rollback;
