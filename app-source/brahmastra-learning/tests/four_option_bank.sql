begin;
do $$
declare n integer; b record; bad boolean:=false;
begin
 if exists(select 1 from learning_private.practice_bank where published and question->>'type'='mcq' and not learning_private.valid_four_mcq(question,solution)) then raise exception 'Published MCQ not four valid options'; end if;
 if exists(select 1 from learning_private.practice_bank old where not old.published and old.id like 'starter-%' and old.question->>'type'='mcq'
 and not exists(select 1 from learning_private.practice_bank new where new.id='four-'||old.id and learning_private.valid_four_mcq(new.question,new.solution)
   and (new.published or (new.step_number<=10 and new.question->>'curriculum_day'='1' and new.question->>'format'='paired')
       or exists(select 1 from learning_private.practice_bank q where q.id='quality-single-'||new.id and q.published
         and q.step_number=new.step_number and q.language=new.language and q.question->>'policy_version'='3'
         and q.question->>'reviewed'='true' and learning_private.valid_four_mcq(q.question,q.solution))))) then raise exception 'Archived MCQ missing four-option replacement'; end if;
 if exists(select 1 from learning_private.practice_bank where published and source='fundamentals') then raise exception 'Alphabet bank was not retired'; end if;
 if exists(select 1 from learning_private.practice_bank where published and source='curated-lexicon' and (length(coalesce(question->>'learning_note',''))<20 or length(coalesce(question->>'explanation',''))<20 or (question->>'type'<>'translation' and not learning_private.practice_track_text(question->>'explanation',language)) or not learning_private.practice_track_text(question->>'learning_note',language) or not learning_private.practice_track_text(question->>'revision',language))) then raise exception 'Vocabulary feedback incomplete'; end if;
 select count(*) into n from learning_private.practice_bank where id like 'four-%';
 if n<30000 then raise exception 'Expected bulk conversion, got %',n; end if;
 select count(*) into n from learning_private.practice_bank where published and id like 'quality-single-%';
 if n<30000 then raise exception 'Expected complete curated single-question replacement bank, got %',n; end if;
 if exists(select 1 from learning_private.practice_bank where published and question->>'format'='paired') then raise exception 'Paired questions still published'; end if;
 select * into b from learning_private.practice_bank where not published and question->>'format'='paired' limit 1;
 begin update learning_private.practice_bank set published=true where id=b.id;
 exception when check_violation then bad:=true; end;
 if not bad then raise exception 'Paired publication gate failed'; end if;
 bad:=false;
 if exists(select 1 from learning_private.practice_bank q
  left join learning_private.practice_bank old on old.id=substring(q.id from 16)
  where q.published and q.id like 'quality-single-%' and
   (old.id is null or old.published or q.step_number<>old.step_number or q.language<>old.language
    or q.question->>'format'='paired' or q.question->>'reviewed' is distinct from 'true'
    or length(coalesce(q.question->>'learning_note',''))<20 or length(coalesce(q.question->>'explanation',''))<45
    or (q.language='hi' and q.question->>'prompt' ~ '[A-Za-z]'))) then
    raise exception 'Invalid curated replacement or legacy row still published'; end if;
 select * into b from learning_private.practice_bank where not published and id like 'starter-%' and question->>'type'='mcq' limit 1;
 begin update learning_private.practice_bank set published=true where id=b.id;
 exception when check_violation then bad:=true; end;
 if not bad then raise exception 'Short MCQ gate failed'; end if;
 if learning_private.upgrade_authored_four_mcqs()<>0 then raise exception 'Upgrade not idempotent'; end if;
end $$;
insert into auth.users(id,email) values('d5000000-0000-4000-8000-000000000001','four-option-test@example.test');
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
 values('d5000000-0000-4000-8000-000000000001','Four Option Test','both','both','Beginner','Master',90,30,false);
select set_config('request.jwt.claim.sub','d5000000-0000-4000-8000-000000000001',true);
do $$
declare state jsonb; old jsonb; items jsonb; before_answers jsonb; a uuid; item jsonb; correct jsonb; quiz jsonb;
begin
 state:=public.begin_practice();a:=(state#>>'{attempt,id}')::uuid;
 if jsonb_array_length(state#>'{attempt,items}')<>10 or state#>>'{pace,daily_steps}'<>'3' then raise exception 'Adaptive step count incorrect'; end if;
 select learning_private.public_item(question)||jsonb_build_object('id',id) into old
 from learning_private.practice_bank where id like 'starter-1-en-b-1-%' and not published and question->>'type'='mcq' order by id limit 1;
 update learning_private.practice_attempts set items=jsonb_set(practice_attempts.items,'{0}',old) where id=a;
 perform public.answer_practice(a,old->>'id',jsonb_build_object('value',(select solution->'value' from learning_private.practice_bank where id=old->>'id')));
 select answers into before_answers from learning_private.practice_attempts where id=a;
 update learning_private.practice_attempts set items=jsonb_set(practice_attempts.items,'{2}',(select learning_private.public_item(question)||jsonb_build_object('id',id)
 from learning_private.practice_bank where id like 'starter-1-en-b-1-%' and not published and question->>'type'='mcq' and id<>old->>'id' order by id limit 1)) where id=a;
 state:=public.practice_overview();items:=state#>'{attempt,items}';
 if items->0 is distinct from old or state#>'{attempt,answers}' is distinct from before_answers then raise exception 'Answered history changed'; end if;
 if exists(select 1 from jsonb_array_elements(items) i where not(before_answers ? (i->>'id')) and i->>'type'='mcq' and (jsonb_array_length(i->'options')<>4 or i->>'format'='paired')) then raise exception 'Unanswered legacy MCQ survived'; end if;
 if items is distinct from public.practice_overview()#>'{attempt,items}' then raise exception 'Resume not stable'; end if;
 item:=items->2;
 select solution->'value' into correct from learning_private.practice_bank where id=item->>'id';
 if public.answer_practice(a,item->>'id',jsonb_build_object('value',correct))->>'correct'<>'true' then raise exception 'Replacement grading broken'; end if;
 quiz:=public.get_weekly_quiz('Asia/Kolkata');
 if jsonb_array_length(quiz->'questions')<>30 or exists(select 1 from jsonb_array_elements(quiz->'questions') i where jsonb_array_length(i->'options')<>4) then raise exception 'Weekly option gate failed'; end if;
end $$;
rollback;
