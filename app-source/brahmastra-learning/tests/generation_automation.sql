begin;
select set_config('request.jwt.claim.role','service_role',true);
-- Round-robin coverage starts every tier before filling later steps of one tier.
do $$
declare batch jsonb; seen integer[]:='{}'; job jsonb; retry_step integer;
begin
  delete from learning_private.practice_generation_runs where run_day=learning_private.common_today();
  for n in 1..3 loop
    batch:=public.reserve_practice_generation(2);
    for job in select value from jsonb_array_elements(batch->'jobs') loop
      seen:=array_append(seen,(job->>'step')::int);
    end loop;
  end loop;
  if not array[1,11,31,61,101] <@ seen then raise exception 'An upper tier is starved: %',seen; end if;
  -- Both claimed jobs release even after a quota failure; retry uses a backoff.
  retry_step:=seen[1];
  perform public.finish_practice_generation(learning_private.common_today(),retry_step,'[]','Gemini quota exceeded (HTTP 429)');
  if not exists(select 1 from learning_private.practice_generation_runs where run_day=learning_private.common_today()
    and step_number=retry_step and status='partial' and next_retry_at>now()) then raise exception 'Missing practice retry backoff'; end if;
  update learning_private.practice_generation_runs set attempts=4,status='failed',next_retry_at=now()-interval '1 minute'
    where run_day=learning_private.common_today() and step_number=retry_step;
  update learning_private.practice_generation_runs set generated=5,status='done' where run_day=learning_private.common_today() and step_number<>retry_step;
  batch:=public.reserve_practice_generation(2);
  if batch#>>'{jobs,0,step}'<>retry_step::text then raise exception 'Legacy four-attempt failures never recover'; end if;
  perform public.record_gemini_call('practice-generator','gemini-3.1-flash-lite',200,10,20,30);
  if not exists(select 1 from learning_private.gemini_usage where day=learning_private.common_today() and feature='practice-generator') then
    raise exception 'Practice usage is missing'; end if;
end;
$$;
-- An entire day reaches exactly 750 and then stops claiming work.
do $$
declare batch jsonb; job jsonb; drafts jsonb;
begin
  delete from learning_private.practice_generation_runs where run_day=learning_private.common_today();
  for cycle in 1..30 loop
    batch:=public.reserve_practice_generation(5);
    if jsonb_array_length(batch->'jobs')<>5 then raise exception 'Incomplete claim during full-day simulation'; end if;
    for job in select value from jsonb_array_elements(batch->'jobs') loop
      select jsonb_agg(jsonb_build_object('type','mcq','language',case when n%2=1 then 'en' else 'hi' end,
        'policy_version',2,'curriculum_day',1,'skill','test-recognition',
        'prompt','Automation pipeline step '||(job->>'step')||' item '||n,
        'options','["A","B","C","D"]'::jsonb,'answer',0,
        'explanation','A is the correct answer in this isolated pipeline test.',
        'revision','Review the basic recognition task.')) into drafts from generate_series(1,5) n;
      perform public.finish_practice_generation(learning_private.common_today(),(job->>'step')::int,drafts,null);
    end loop;
  end loop;
  if (select sum(generated) from learning_private.practice_generation_runs where run_day=learning_private.common_today())<>750 then
    raise exception 'Full-day generation did not reach 750'; end if;
  if jsonb_array_length(public.reserve_practice_generation(5)->'jobs')<>0 then raise exception 'Daily target permits extra paid generation'; end if;
end;
$$;
update learning_private.generation_settings set enabled=true,auto_language=true,run_time='00:00';
do $$
declare run jsonb; plan jsonb; again jsonb; original uuid; topics jsonb; result jsonb; next_edition jsonb;
begin
  -- A full evergreen GK bank must not suppress this day's new GK target.
  plan:=learning_private.daily_generation_demand(learning_private.common_today(),'{"en":4,"hi":4,"gk":2,"current":2}');
  if not exists(select 1 from jsonb_array_elements(plan->'jobs') j where j->>'category'='gk' and j->>'count'='2') then
    raise exception 'Evergreen inventory masked daily generation'; end if;
  run:=public.reserve_editorial_run('scheduled'); original:=(run->>'id')::uuid;
  if original is null then raise exception 'Automatic run not reserved'; end if;
  if public.reserve_editorial_run('scheduled') is not null then raise exception 'Overlapping editorial reservation'; end if;
  perform public.finish_adaptive_editorial_run(original,'[]','{"requested":2,"reasons":[{"code":"rate_limit"}]}');
  if public.reserve_editorial_run('scheduled') is not null then raise exception 'Rate-limit backoff bypassed'; end if;
  update learning_private.generation_runs set next_retry_at=now()-interval '1 minute' where id=original;
  again:=public.reserve_editorial_run('scheduled');
  if again->>'id'<>original::text or (select attempts from learning_private.generation_runs where id=original)<>2 then
    raise exception 'Failed scheduled row blocks all later retries'; end if;
  -- Grounded publication supplies the metadata required by the daily feed.
  perform public.finish_adaptive_editorial_run(original,jsonb_build_array(jsonb_build_object('type','question','data',
    jsonb_build_object('kind','gk','mode','both','level','Beginner','category','Current affairs','topic','Test event',
      'prompt','Which event is supported by this cited test source?', 'options','["A","B","C","D"]'::jsonb,
      'answer',0,'explanation','A is the explicitly supported test answer.',
      'source','https://example.test/news','dateBasis','publication','sourceTitle','Test publisher','sourcePublishedAt',learning_private.common_today(),'eventDate',learning_private.common_today()))),'{"requested":1,"reasons":[]}');
  if not exists(select 1 from learning_private.questions where data->>'category'='Current affairs' and data ? 'verifiedAt') then
    raise exception 'Cited current affairs cannot reach the edition'; end if;
  -- Existing topic snapshots and quizzes remain stable while a partial edition fills.
  insert into learning_private.shared_editions(day,knowledge) values(learning_private.common_today(),
    '[{"id":"preserved-topic","category":"General Knowledge","title":"Existing saved topic"}]')
    on conflict(day) do update set knowledge=excluded.knowledge;
  perform public.prepare_shared_edition(learning_private.common_today());
  select knowledge into topics from learning_private.shared_editions where day=learning_private.common_today();
  if jsonb_array_length(topics)<2 or topics->0->>'id'<>'preserved-topic' then raise exception 'Partial edition was frozen or overwritten'; end if;
  if not exists(select 1 from jsonb_array_elements(topics) t where t->>'category'='Current affairs') then raise exception 'Cited news is absent from daily topics'; end if;
  perform public.publish_knowledge_topics((select jsonb_agg(jsonb_build_object('title','Automation topic '||n,
    'kind','GK','category','General Knowledge','position',3000,'summary','A unique test topic.',
    'paragraphs',jsonb_build_array('An educational test paragraph.'),'action','Read and practise.',
    'practice',jsonb_build_object('prompt','Automation practice '||n,'options','["A","B","C","D"]'::jsonb,
      'answer',0,'explanation','A is the supported answer.'))) from generate_series(1,6) n));
  perform public.prepare_shared_edition(learning_private.common_today());
  select knowledge into topics from learning_private.shared_editions where day=learning_private.common_today();
  if jsonb_array_length(topics)<>6 or topics->0->>'id'<>'preserved-topic' then raise exception 'New articles did not fill the saved edition'; end if;
  perform public.prepare_shared_edition(learning_private.common_today());
  if not exists(select 1 from jsonb_array_elements(topics) t where t->>'category'='Current affairs' and t->>'dateBasis'='publication') then
    raise exception 'Publication-date provenance was lost'; end if;
  if topics is distinct from (select knowledge from learning_private.shared_editions where day=learning_private.common_today()) then
    raise exception 'A complete edition changed on retry'; end if;
  if has_function_privilege('anon','public.reserve_practice_generation(integer)','execute') or
    has_function_privilege('authenticated','public.plan_editorial_run(uuid)','execute') then raise exception 'Generator exposed to learners'; end if;
  if not exists(select 1 from cron.job where jobname='brahmastra-practice-generation' and schedule='* * * * *') then
    raise exception 'Practice scheduler remains slow'; end if;
  if exists(select 1 from cron.job where jobname in ('brahmastra-current-refill','brahmastra-daily-edition-retry')) then
    raise exception 'Conflicting one-shot cron gates remain'; end if;
end;
$$;
rollback;
