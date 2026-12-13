-- Run against a disposable database with all migrations and starter content applied.
begin;
insert into auth.users(id,email) values
 ('a0000000-0000-4000-8000-000000000003','skip-one@example.test'),
 ('a0000000-0000-4000-8000-000000000004','skip-two@example.test');
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes)
values ('a0000000-0000-4000-8000-000000000003','Skip fixture','en','both','Beginner','Foundation',30,15),
       ('a0000000-0000-4000-8000-000000000004','Second fixture','en','both','Beginner','Foundation',30,15);
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000003',true);
do $$
declare today date:=learning_private.common_today(); first_user uuid:=auth.uid();
begin
  if has_function_privilege('anon','public.study_optional_activity(text,date,boolean)','execute') then
    raise exception 'Anonymous users can record a skip';
  end if;
  perform public.prepare_shared_edition(today);
  if public.study_optional_skip_count()<>0 then raise exception 'An unopened edition counted as skipped'; end if;
  if public.study_optional_activity('daily_quiz',today,true)->>'skipped' is distinct from 'true' then
    raise exception 'Daily Quiz skip was not saved';
  end if;
  perform public.study_optional_activity('daily_quiz',today,true);
  if public.study_optional_skip_count()<>1 then raise exception 'The same edition counted twice'; end if;
  perform set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000004',true);
  if public.study_optional_skip_count()<>0 then raise exception 'Skip leaked between accounts'; end if;
  perform set_config('request.jwt.claim.sub',first_user::text,true);
  perform public.study_optional_activity('daily_words',today,true);
  if public.study_optional_skip_count()<>2 then raise exception 'A second activity did not count'; end if;
  perform public.study_optional_activity('daily_words',today,false);
  if public.study_optional_skip_count()<>1 then raise exception 'Undo did not remove the skip'; end if;
  insert into public.quiz_results(user_id,day,score,total,answers) values(first_user,today,8,10,'{}');
  if public.study_optional_skip_count()<>0 then raise exception 'A completed activity still counts as skipped'; end if;
  begin
    perform public.study_optional_activity('daily_quiz',today+1,true);
    raise exception 'A future activity was accepted';
  exception when raise_exception then
    if sqlerrm<>'This activity is no longer available to skip' then raise; end if;
  end;
end;
$$;
rollback;
