begin;
select set_config('request.jwt.claim.role','service_role',true);
do $$
declare a jsonb; b jsonb; j uuid; drafts jsonb; approved jsonb;
begin
 a:=public.reserve_smart_gemini('shared','content','practice-generator','gemini-test',1000,false);
 if a->>'allowed'<>'true' then raise exception 'Initial quota admission failed %',a; end if;
 b:=public.reserve_smart_gemini('shared','learning','practice-review','gemini-test',1000,false);
 if b->>'reason'<>'minute_budget' then raise exception 'Shared budget not enforced %',b; end if;
 perform public.finish_smart_gemini((a->>'id')::uuid,429,0,60);
 b:=public.reserve_smart_gemini('shared','content','practice-generator','gemini-test',1000,false);
 if b->>'reason'<>'cooldown' then raise exception 'Cooldown not enforced %',b; end if;
 if public.claim_smart_practice() is not null then raise exception 'Default refill should be off'; end if;
 insert into learning_private.smart_practice_jobs(day,step,language,requested,minimum_mcq)
 values(learning_private.common_today(),11,'en',1,1) returning id into j;
 drafts:=jsonb_build_array(jsonb_build_object('type','mcq','language','en','curriculum_day',1,'skill','test-v2',
 'prompt','A colleague arrives at noon. Which greeting starts a conversation politely?','options',jsonb_build_array('Good afternoon','Good night','Goodbye','See you tomorrow'),
 'answer',0,'explanation','Good afternoon is a greeting for the middle of the day, so it suits a meeting at noon.',
 'revision','Use time-appropriate greetings.','learning_note','Match the greeting to the time. For example, say Good evening when starting a meeting at night.'));
 perform public.stage_smart_practice(j,drafts,null);
 if not exists(select 1 from learning_private.smart_practice_jobs where id=j and status='pending_review') then raise exception 'Draft not staged'; end if;
 if public.finish_smart_practice(j,drafts,null)->>'accepted'<>'0' then raise exception 'Unreviewed publication'; end if;
 update learning_private.smart_practice_settings set enabled=true;
 update learning_private.smart_practice_jobs set review_after=now()-interval '1 second' where id=j;
 a:=public.claim_smart_practice();
 if a->>'id'<>j::text or a->>'phase'<>'review' then raise exception 'Review claim missing %',a; end if;
 approved:=public.finish_smart_practice(j,drafts,null);
 if approved->>'accepted'<>'1' then raise exception 'Review publication failed %',approved; end if;
 if not exists(select 1 from learning_private.practice_bank where id like 'smart-'||j::text||'-%' and question->>'reviewed'='true') then raise exception 'Approved bank row missing'; end if;
 if has_function_privilege('anon','public.reserve_smart_gemini(text,text,text,text,integer,boolean)','execute')
 or has_function_privilege('authenticated','public.finish_smart_practice(uuid,jsonb,text)','execute') then raise exception 'Private RPC exposed'; end if;
end $$;
rollback;
