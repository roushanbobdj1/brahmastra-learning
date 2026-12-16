begin;
select set_config('request.jwt.claim.role','service_role',true);
insert into learning_private.practice_bank(id,step_number,language,question,solution,source)
values ('quality-test-single',1,'en',
  '{"type":"mcq","language":"en","prompt":"A friend arrives at 9 a.m. Which phrase starts a conversation politely?","options":["Good morning","Goodbye","Good night","See you later"],"explanation":"Good morning fits because the friend arrives at the beginning of the day.","revision":"Use a greeting suited to the time.","learning_note":"Match the greeting to the time and purpose of the conversation.","policy_version":3,"curriculum_day":1,"skill":"greetings","reviewed":true}',
  '{"type":"mcq","value":"Good morning"}','gemini');
do $$
declare result jsonb;
begin
 if not exists(select 1 from learning_private.practice_candidates(1,'en') where id='quality-test-single') then
   raise exception 'Quality single is not eligible for the first lesson';
 end if;
 if (select count(*) from learning_private.select_practice_items('00000000-0000-4000-8000-000000000000',1,'en',10,true)
   where question->>'policy_version'='3') <> 10 then raise exception 'Reviewed quality questions were not prioritized'; end if;
 if (select count(*) from learning_private.practice_candidates(1,'hi') where id like 'quality-starter-v3-hi-%')<>30 then
   raise exception 'Hindi starter batch missing'; end if;
 update learning_private.smart_practice_settings set enabled=true;
 result:=public.claim_smart_practice();
 if result->>'phase'<>'generate' or (result->>'step')::integer not between 1 and 150 then
   raise exception 'Rotating quality backfill did not claim a step: %',result;
 end if;
end $$;
rollback;
