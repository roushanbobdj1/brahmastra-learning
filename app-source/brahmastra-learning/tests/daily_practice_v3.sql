begin;
insert into auth.users(id,email) values('c4000000-0000-4000-8000-000000000001','practice-v3-test@example.test');
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
 values('c4000000-0000-4000-8000-000000000001','V3 Test','both','both','Beginner','Master',90,30,false);
select set_config('request.jwt.claim.sub','c4000000-0000-4000-8000-000000000001',true);
do $$
declare state jsonb; items jsonb; retry jsonb; item jsonb; prev jsonb; id_key uuid; step_key int; lang text; n int;
begin
 perform public.practice_overview();
 state:=public.begin_practice();items:=state#>'{attempt,items}';id_key:=(state#>>'{attempt,id}')::uuid;
 if jsonb_array_length(items)<>10 or state#>>'{pace,daily_steps}'<>'3' then raise exception 'Expected three ten-question steps'; end if;
 if (select count(*) from jsonb_array_elements(items) v where v->>'language'='en')<>5 then raise exception 'Both not balanced'; end if;
 if exists(select 1 from jsonb_array_elements(items) with ordinality x(v,ord) where v->>'language'<>case when ord%2=1 then 'en' else 'hi' end) then raise exception 'Both not interleaved'; end if;
 if exists(select 1 from jsonb_array_elements(items) v where v->>'type'='mcq' and jsonb_array_length(v->'options')<>4) then raise exception 'Short MCQ assigned'; end if;
 if items is distinct from public.practice_overview()#>'{attempt,items}' then raise exception 'Resume shuffle'; end if;
 for item in select value from jsonb_array_elements(items) loop
  perform public.answer_practice(id_key,item->>'id','{"value":"__wrong__"}');
 end loop;
 perform public.finish_practice(id_key);
 update public.learning_plans set language='hi' where user_id=auth.uid();
 state:=public.begin_practice();retry:=state#>'{attempt,items}';
 if exists(select 1 from jsonb_array_elements(retry) v where v->>'language'<>'hi' or (v->>'type'='mcq' and jsonb_array_length(v->'options')<>4)) then raise exception 'Retry did not use latest language / four options'; end if;
 select question,solution into item,prev from learning_private.practice_bank where id=retry->0->>'id';
 for n in 1..30 loop
 if (select ord from jsonb_array_elements_text(learning_private.daily_shuffle(item,prev,item)->'options') with ordinality x(v,ord) where v=prev->>'value')=
    (select ord from jsonb_array_elements_text(item->'options') with ordinality x(v,ord) where v=prev->>'value') then
 raise exception 'Retry retained previous correct position'; end if;
 end loop;
 foreach step_key in array array[1,2,11,31,61,101,150] loop
 foreach lang in array array['en','hi'] loop
 select count(*) into n from learning_private.daily_practice_pick(auth.uid(),step_key,lang,60);
 if n<>60 then raise exception 'Four-option safe daily coverage missing %/%: %',step_key,lang,n; end if;
 end loop;
 end loop;
 if exists(select 1 from learning_private.practice_bank where id like 'daily4-%' and (
 jsonb_array_length(question->'options')<>4 or not(question->'options' ? (solution->>'value')))) then raise exception 'Invalid composed question'; end if;
end $$;
rollback;
