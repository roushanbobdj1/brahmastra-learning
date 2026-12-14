-- Run against a disposable, seeded database with all migrations applied as postgres.
begin;
insert into auth.users(id,email) values
 ('a0000000-0000-4000-8000-000000000001','study-fixture-one@example.test'),
 ('a0000000-0000-4000-8000-000000000002','study-fixture-two@example.test');
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000001',true);
do $$
begin
  begin
    perform public.get_study_course();
    raise exception 'Onboarding was bypassed';
  exception when raise_exception then
    if sqlerrm<>'Complete learner setup first' then raise; end if;
  end;
end;
$$;
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
values ('a0000000-0000-4000-8000-000000000001','Test learner','both','both','Beginner','Intermediate',90,30,true),
       ('a0000000-0000-4000-8000-000000000002','Private learner','hi','both','Beginner','Intermediate',60,20,false);
select public.get_study_course();
do $$
declare
  learner uuid:=auth.uid(); today date:=learning_private.learner_day(learner);
  first_task text; second_task text; task text; wrong uuid; right_attempt uuid;
  task_count int; edition jsonb; shared_result jsonb; weekly_material jsonb;
begin
  select count(*) into task_count from learning_private.study_tasks where user_id=learner;
  if task_count<2 then raise exception 'Expected at least one task per selected language'; end if;
  if (select sum(minutes) from learning_private.study_tasks where user_id=learner)>30 then
    raise exception 'Assigned lessons exceed the learner time budget';
  end if;
  select lesson_id into first_task from learning_private.study_tasks where user_id=learner and position=1;
  select lesson_id into second_task from learning_private.study_tasks where user_id=learner and position=2;
  if (select count(distinct l.data->>'track') from learning_private.study_tasks t join public.lessons l on l.id=t.lesson_id where t.user_id=learner)<>2 then
    raise exception 'The both-language course must include both tracks';
  end if;
  begin
    perform public.reserve_tutor_attempt(learner,second_task,repeat('Answer ',10));
    raise exception 'Locked lesson was assessed';
  exception when raise_exception then
    if sqlerrm<>'Complete the previous lesson first' then raise; end if;
  end;
  perform public.study_draft(first_task,'My answer in progress');
  if public.study_draft(first_task)<>'My answer in progress' then raise exception 'Draft was lost'; end if;
  wrong:=public.reserve_tutor_attempt(learner,first_task,'A short answer.');
  update public.lesson_attempts set status='retry',score=79 where id=wrong;
  begin
    perform public.complete_lesson(first_task,'Asia/Kolkata');
    raise exception '79 passed';
  exception when raise_exception then
    if sqlerrm<>'Pass the lesson assessment with at least 80 percent' then raise; end if;
  end;
  update learning_private.study_days set assigned_on=today-2 where user_id=learner;
  perform public.get_study_course();
  if (select count(*) from learning_private.study_days where user_id=learner)<>1 then raise exception 'Missed day created a new assignment'; end if;
  for task in select lesson_id from learning_private.study_tasks where user_id=learner order by position loop
    right_attempt:=public.reserve_tutor_attempt(learner,task,repeat('Answer ',10));
    update public.lesson_attempts set status='passed',score=80 where id=right_attempt;
    perform public.complete_lesson(task,'Asia/Kolkata');
    if task=first_task and exists(select 1 from learning_private.study_days where user_id=learner and completed_on is not null)
      then raise exception 'Partial work completed the day'; end if;
  end loop;
  perform public.get_study_course();
  if (select count(*) from learning_private.study_days where user_id=learner and completed_on=today)<>1 then
    raise exception 'Expected one completion';
  end if;
  if (select count(*) from learning_private.study_days where user_id=learner)<>1 then
    raise exception 'Refreshing generated a duplicate day';
  end if;
  update learning_private.study_days set completed_on=today-1 where user_id=learner;
  perform public.get_study_course();
  if not exists(select 1 from learning_private.study_days where user_id=learner and number=2 and completed_on is null) then
    raise exception 'The next active study date did not create day two';
  end if;
  weekly_material:=public.reserve_weekly_review(learner);
  if jsonb_array_length(weekly_material->'lessons')<>task_count then raise exception 'Weekly material contains unstudied lessons'; end if;
  edition:=public.get_daily_quiz('Asia/Kolkata');
  if jsonb_array_length(edition->'questions')<>10 then raise exception 'Daily quiz needs ten questions'; end if;
  if edition#>'{questions,0,answer}' is not null then raise exception 'Daily answers were exposed'; end if;
  if jsonb_array_length(public.study_daily_content()->'words')<>10 then raise exception 'Expected ten shared words'; end if;
  begin
    perform public.study_grade_words((public.study_daily_content()->>'day')::date,'{}');
    raise exception 'Vocabulary test opened early';
  exception when raise_exception then
    if sqlerrm<>'Mark all ten words as learned first' then raise; end if;
  end;
  perform public.study_heartbeat('bb000000-0000-4000-8000-000000000001',first_task);
  update learning_private.study_presence set last_ping=clock_timestamp()-interval '15 seconds' where user_id=learner;
  perform public.study_heartbeat('bb000000-0000-4000-8000-000000000001',first_task);
  perform public.study_heartbeat('bb000000-0000-4000-8000-000000000002',first_task);
  if (select count(*) from learning_private.study_ticks where user_id=learner)<>1 then
    raise exception 'Duplicate study time was accepted';
  end if;
  if public.study_leaderboard('weekly')->>'my_rank'<>'1' then raise exception 'Active participant missing from leaderboard'; end if;
  perform set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000002',true);
  shared_result:=public.get_daily_quiz('Pacific/Auckland');
  if shared_result->'questions' is distinct from edition->'questions' then raise exception 'Daily quiz differs by learner'; end if;
  perform public.get_study_course();
  if exists(select 1 from learning_private.study_tasks t join public.lessons l on l.id=t.lesson_id where t.user_id=auth.uid() and l.data->>'track'<>'hi') then
    raise exception 'Hindi-only plan assigned another language';
  end if;
  if public.study_leaderboard('weekly')->>'my_rank' is not null then raise exception 'Private learner ranked publicly'; end if;
end;
$$;
rollback;
