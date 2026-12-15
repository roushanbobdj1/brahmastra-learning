begin;
insert into auth.users(id,email) select ('eb000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'pace-'||n||'@example.test' from unnest(array[10,15,20,30,45,60]) n;
insert into public.learning_plans(user_id,display_name,language,knowledge,start_level,target_level,target_days,minutes,leaderboard)
select id,'Pace test','both','both','Beginner','Master',90,right(id::text,2)::integer,false from auth.users where id::text like 'eb000000-%';
do $$
declare m integer; learner uuid; state jsonb; item jsonb; aid uuid; today date; n integer; goal integer;
begin
 foreach m in array array[10,15,20,30,45,60] loop
   learner:=('eb000000-0000-4000-8000-'||lpad(m::text,12,'0'))::uuid;
   perform set_config('request.jwt.claim.sub',learner::text,true);
   state:=public.practice_overview();today:=(state->>'today')::date;
   goal:=m/10;
   if state#>>'{pace,daily_steps}'<>goal::text then raise exception 'Initial pace % incorrect',m;end if;
   for n in 1..goal loop
     state:=public.begin_practice();aid:=(state#>>'{attempt,id}')::uuid;
     if jsonb_array_length(state#>'{attempt,items}')<>10 or state#>>'{attempt,step}'<>n::text then raise exception 'Step assignment incorrect for %',m;end if;
     if n=1 then
       update public.learning_plans set minutes=case when m=60 then 10 else 60 end where user_id=learner;
       if public.practice_overview()#>>'{pace,daily_steps}'<>goal::text then raise exception 'Setup bypassed daily lock';end if;
       update public.learning_plans set minutes=m where user_id=learner;
     end if;
     for item in select value from jsonb_array_elements(state#>'{attempt,items}') loop
       perform public.answer_practice(aid,item->>'id',jsonb_build_object('value',(select solution->'value' from learning_private.practice_bank where id=item->>'id')));
     end loop;
     state:=public.finish_practice(aid);
     if state->>'step'<>(n+1)::text or state#>>'{pace,passed_today}'<>n::text then raise exception 'Step did not advance for %',m;end if;
     if public.finish_practice(aid)->>'step'<>(n+1)::text then raise exception 'Duplicate submission advanced twice';end if;
   end loop;
   if state#>>'{pace,remaining_steps}'<>'0' or public.begin_practice()#>>'{attempt,id}'<>aid::text then raise exception 'Daily cap bypassed for %',m;end if;
   -- Simulate prior successful study day to confirm the fractional alternation.
   update learning_private.practice_attempts set finished_at=finished_at-interval '1 day' where user_id=learner;
   update learning_private.practice_progress set pace_day=today-1,last_advanced=today-1 where user_id=learner;
   state:=public.practice_overview();
   if state#>>'{pace,daily_steps}'<>(goal+case when m in (15,45) then 1 else 0 end)::text then raise exception 'Fractional carry incorrect for %',m;end if;
 end loop;
 -- A new mastery check spans the tier, is stable on reopen, and requires each language.
 learner:='eb000000-0000-4000-8000-000000000060';
 perform set_config('request.jwt.claim.sub',learner::text,true);
 update learning_private.practice_progress set current_step=10,pace_day=null,pace_minutes=null,pace_limit=null,pace_carry=0,last_advanced=today-1 where user_id=learner;
 state:=public.begin_practice();aid:=(state#>>'{attempt,id}')::uuid;
 if state#>>'{attempt,mastery}'<>'true' or jsonb_array_length(state#>'{attempt,items}')<>10 then raise exception 'Mastery not assigned';end if;
 if (select count(distinct (value->>'curriculum_day')) from jsonb_array_elements(state#>'{attempt,items}'))<3 then raise exception 'Mastery did not span level';end if;
 if public.practice_overview()#>'{attempt,items}' is distinct from state#>'{attempt,items}' then raise exception 'Mastery changed on resume';end if;
 n:=0;
 for item in select value from jsonb_array_elements(state#>'{attempt,items}') loop
   if item->>'language'='hi' then n:=n+1;end if;
   perform public.answer_practice(aid,item->>'id',jsonb_build_object('value',case when item->>'language'='hi' and n<=2 then '"__wrong__"'::jsonb else (select solution->'value' from learning_private.practice_bank where id=item->>'id') end));
 end loop;
 state:=public.finish_practice(aid);
 if state->>'step'<>'10' or state#>>'{attempt,score}'<>'8' or state#>>'{attempt,passed}'<>'false' then raise exception 'Aggregate score incorrectly passed mastery';end if;
 state:=public.begin_practice();aid:=(state#>>'{attempt,id}')::uuid;
 for item in select value from jsonb_array_elements(state#>'{attempt,items}') loop
   perform public.answer_practice(aid,item->>'id',jsonb_build_object('value',(select solution->'value' from learning_private.practice_bank where id=item->>'id')));
 end loop;
 state:=public.finish_practice(aid);
 if state->>'step'<>'11' or state->>'level'<>'Foundation' or state#>>'{pace,remaining_steps}'<>'5' then raise exception 'Mastery promotion incorrect';end if;
end $$;
rollback;
