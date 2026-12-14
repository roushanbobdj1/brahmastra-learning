-- Completion, not elapsed calendar time, advances the learning path.
begin;
insert into auth.users(id,email) values
 ('b3000000-0000-4000-8000-000000000001','completion-days@example.test'),
 ('b3000000-0000-4000-8000-000000000002','completion-boundary@example.test');
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard,created_at)
values ('b3000000-0000-4000-8000-000000000001','Completion Test','en','both','Beginner','Master',90,10,true,now()-interval '90 days'),
 ('b3000000-0000-4000-8000-000000000002','Boundary Test','hi','both','Beginner','Master',90,10,false,now()-interval '90 days');
select set_config('request.jwt.claim.sub','b3000000-0000-4000-8000-000000000001',true);
do $$
declare active jsonb; attempt_id uuid; original_items jsonb; original_answers jsonb; item jsonb;
  today date; missed date; ordinal integer; rejected boolean; orphan uuid;
begin
  active := public.practice_overview(); today := (active->>'today')::date; missed := today-8;
  if active->>'step'<>'1' or active->>'learning_day'<>'1' or active->>'completed_days'<>'0' then
    raise exception 'Calendar age granted unearned progress'; end if;
  active := public.begin_practice(); attempt_id := (active#>>'{attempt,id}')::uuid;
  original_items := active#>'{attempt,items}';
  for item in select value from jsonb_array_elements(original_items) with ordinality x(value,ord) where ord<=3 loop
    perform public.answer_practice(attempt_id,item->>'id',jsonb_build_object('value',
      (select solution->'value' from learning_private.practice_bank where id=item->>'id')));
  end loop;
  active := public.practice_overview(); original_answers := active#>'{attempt,answers}';
  update learning_private.practice_attempts set study_day=missed,created_at=now()-interval '8 days' where id=attempt_id;
  active := public.practice_overview();
  if active#>>'{attempt,id}'<>attempt_id::text or active#>'{attempt,items}' is distinct from original_items
    or active#>'{attempt,answers}' is distinct from original_answers or active->>'learning_day'<>'1'
    or active->>'step'<>'1' or active->>'completed_days'<>'0' then raise exception 'Absence lost or advanced saved work'; end if;
  active := public.begin_practice();
  if active#>>'{attempt,id}'<>attempt_id::text or
    (select count(*) from learning_private.practice_attempts where user_id=auth.uid())<>1 then
    raise exception 'New date created a replacement assignment'; end if;
  rejected := false;
  begin perform public.finish_practice(attempt_id);
  exception when raise_exception then
    if sqlerrm<>'Answer every question first' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Incomplete work advanced the day'; end if;
  for item in select value from jsonb_array_elements(original_items) with ordinality x(value,ord) where ord>3 loop
    perform public.answer_practice(attempt_id,item->>'id',jsonb_build_object('value',
      (select solution->'value' from learning_private.practice_bank where id=item->>'id')));
  end loop;
  active := public.finish_practice(attempt_id);
  if active->>'step'<>'2' or active->>'learning_day'<>'2' or active->>'completed_days'<>'1'
    or active->>'last_advanced'<>today::text or active#>>'{attempt,id}'<>attempt_id::text then
    raise exception 'Resumed pass was not credited on completion day'; end if;
  if public.practice_history()#>>'{0,day}'<>today::text or public.practice_history()#>>'{0,started_on}'<>missed::text then
    raise exception 'History did not retain assignment date and completion credit'; end if;
  if public.study_leaderboard('streak')#>>'{entries,0,streak}'<>'1' then raise exception 'Resumed pass did not earn today’s streak'; end if;
  active := public.finish_practice(attempt_id);
  if active->>'step'<>'2' then raise exception 'Repeated submission advanced twice'; end if;
  active := public.begin_practice();
  if active#>>'{attempt,id}'<>attempt_id::text then raise exception 'Resumed pass unlocked another step today'; end if;
  -- Legacy unfinished attempts cannot bypass the same-day cap by using an old assignment date.
  insert into learning_private.practice_attempts(user_id,study_day,step_number,attempt_number,items,answers,total)
    select user_id,today-6,2,1,items,answers,total from learning_private.practice_attempts where id=attempt_id
    returning id into orphan;
  rejected := false;
  begin perform public.finish_practice(orphan);
  exception when raise_exception then
    if sqlerrm<>'The next step opens on your next study day' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'An old assignment bypassed the daily cap'; end if;
  delete from learning_private.practice_attempts where id=orphan;
  -- Simulate the next calendar date, then another week away with a failed attempt.
  update learning_private.practice_attempts set finished_at=now()-interval '1 day' where id=attempt_id;
  update learning_private.practice_progress set last_advanced=today-1 where user_id=auth.uid();
  active := public.practice_overview();
  if active->>'learning_day'<>'2' or active->'attempt'<>'null'::jsonb then raise exception 'Idle date advanced or displayed yesterday as today'; end if;
  active := public.begin_practice(); attempt_id := (active#>>'{attempt,id}')::uuid;
  original_items := active#>'{attempt,items}';
  update learning_private.practice_attempts set study_day=today-7,created_at=now()-interval '7 days' where id=attempt_id;
  ordinal := 0;
  for item in select value from jsonb_array_elements(original_items) loop
    ordinal := ordinal+1;
    perform public.answer_practice(attempt_id,item->>'id',jsonb_build_object('value',case when ordinal<=7 then
      (select solution->'value' from learning_private.practice_bank where id=item->>'id') else '"__wrong__"'::jsonb end));
  end loop;
  active := public.finish_practice(attempt_id);
  if active->>'step'<>'2' or active->>'learning_day'<>'2' or active#>>'{attempt,passed}'<>'false' then
    raise exception 'A failed resumed attempt advanced progress'; end if;
  active := public.begin_practice();
  if active#>>'{attempt,id}'=attempt_id::text or active#>>'{attempt,step}'<>'2' then raise exception 'Retry did not stay on the unfinished step'; end if;
  if active#>>'{attempt,started_on}'<>today::text then raise exception 'Fresh retry has the wrong assignment date'; end if;
  attempt_id := (active#>>'{attempt,id}')::uuid; ordinal := 0;
  for item in select value from jsonb_array_elements(active#>'{attempt,items}') loop
    ordinal := ordinal+1;
    perform public.answer_practice(attempt_id,item->>'id',jsonb_build_object('value',case when ordinal<=8 then
      (select solution->'value' from learning_private.practice_bank where id=item->>'id') else '"__wrong__"'::jsonb end));
  end loop;
  active := public.finish_practice(attempt_id);
  if active->>'step'<>'3' or active->>'completed_days'<>'2' or active->>'last_advanced'<>today::text then
    raise exception 'Passing retry did not advance exactly once'; end if;
end;
$$;
select set_config('request.jwt.claim.sub','b3000000-0000-4000-8000-000000000002',true);
do $$
declare active jsonb; attempt_id uuid; item jsonb; today date; rejected boolean;
begin
  perform public.practice_overview();
  update learning_private.practice_progress set current_step=10,study_timezone='America/Los_Angeles',last_advanced=null where user_id=auth.uid();
  active := public.begin_practice(); today := (active->>'today')::date;
  attempt_id := (active#>>'{attempt,id}')::uuid;
  update learning_private.practice_attempts set study_day=today-14,created_at=now()-interval '14 days' where id=attempt_id;
  active := public.practice_overview();
  if active->>'level'<>'Beginner' or active->>'step'<>'10' or active->>'learning_day'<>'10' then raise exception 'Missed dates unlocked Foundation'; end if;
  for item in select value from jsonb_array_elements(active#>'{attempt,items}') loop
    perform public.answer_practice(attempt_id,item->>'id',jsonb_build_object('value',
      (select solution->'value' from learning_private.practice_bank where id=item->>'id')));
  end loop;
  active := public.finish_practice(attempt_id);
  if active->>'level'<>'Foundation' or active->>'step'<>'11' or active->>'last_advanced'<>today::text then
    raise exception 'Completed proficiency step did not unlock Foundation on the learner’s local date'; end if;
  -- Other learners cannot submit this learner’s saved attempt.
  perform set_config('request.jwt.claim.sub','b3000000-0000-4000-8000-000000000001',true);
  rejected := false;
  begin perform public.finish_practice(attempt_id);
  exception when raise_exception then
    if sqlerrm<>'Attempt not found' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Cross-learner submission accepted'; end if;
end;
$$;
rollback;
