-- Completion-only continuous learning. No new AI calls, no changes to core progression or competitive boards.
create table learning_private.master_certificates(
 user_id uuid primary key references auth.users(id) on delete cascade,
 certificate_id uuid not null unique default gen_random_uuid(),
 learner_name text not null,
 assigned_start integer not null check(assigned_start between 1 and 150),
 passed_steps integer not null check(passed_steps between 1 and 150),
 completed_on date not null,
 issued_at timestamptz not null default now()
);
alter table learning_private.master_certificates enable row level security;
revoke all on learning_private.master_certificates from public,anon,authenticated;

create table learning_private.master_attempts(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in ('daily','challenge','revision')),
 scope text not null,
 level_end integer not null check(level_end in (10,30,60,100,150)),
 language text not null check(language in ('en','hi','both')),
 items jsonb not null,
 answer_key jsonb not null,
 answers jsonb not null default '{}'::jsonb,
 total integer not null check(total in (10,20)),
 score integer,
 passed boolean,
 created_at timestamptz not null default now(),
 finished_at timestamptz,
 unique(user_id,kind,scope),
 check((kind='challenge' and total=20 and level_end=150) or
       (kind='daily' and total=10 and level_end=150) or (kind='revision' and total=10))
);
alter table learning_private.master_attempts enable row level security;
revoke all on learning_private.master_attempts from public,anon,authenticated;
create index master_attempts_recent_idx on learning_private.master_attempts(user_id,created_at desc);

create function learning_private.require_master(learner uuid)
returns learning_private.practice_progress language plpgsql stable set search_path='' as $$
declare state learning_private.practice_progress;
begin
 perform learning_private.require_learner(learner);
 select * into state from learning_private.practice_progress where user_id=learner;
 if state.current_step is distinct from 151 or state.placed is distinct from true or not exists(
   select 1 from learning_private.practice_attempts a where a.user_id=learner and a.step_number=150 and a.passed is true and a.finished_at is not null
 ) then raise exception 'Finish your assigned practice path to unlock Master Hub';end if;
 return state;
end $$;
revoke all on function learning_private.require_master(uuid) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION learning_private.mastery_practice_pick(step_key integer, lang_key text, needed integer, previous jsonb)
 RETURNS TABLE(id text, question jsonb, solution jsonb, curriculum_day integer)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare first_step integer:=learning_private.step_for_level(learning_private.level_for_step(step_key));
 checkpoint integer; n integer; picked record; used_ids text[]:=array[]::text[]; used_prompts text[]:=array[]::text[];
begin
 if needed<=0 then return;end if;
 if step_key not in (10,30,60,100,150) or needed not in (5,10,20) then raise exception 'Invalid mastery assignment';end if;
 for n in 0..4 loop
   checkpoint:=first_step+(step_key-first_step)*n/4;
   for picked in
    select c.id,c.question,c.solution,c.curriculum_day from learning_private.practice_candidates(checkpoint,lang_key) c
    where not(c.id=any(used_ids)) and not(lower(c.question->>'prompt')=any(used_prompts))
    and (c.question->>'type'<>'mcq' or (jsonb_typeof(c.question->'options')='array' and jsonb_array_length(c.question->'options')=4
      and (select count(distinct v) from jsonb_array_elements_text(c.question->'options') v)=4 and c.question->'options' ? (c.solution->>'value')))
    order by exists(select 1 from jsonb_array_elements(coalesce(previous,'[]')) x where x->>'id'=c.id or lower(x->>'prompt')=lower(c.question->>'prompt')),
      abs(c.curriculum_day-learning_private.practice_day_limit(checkpoint)),random()
    limit needed/5
   loop
     used_ids:=array_append(used_ids,picked.id);used_prompts:=array_append(used_prompts,lower(picked.question->>'prompt'));
     id:=picked.id;question:=picked.question;solution:=picked.solution;curriculum_day:=picked.curriculum_day;return next;
   end loop;
 end loop;
 if cardinality(used_ids)<>needed then raise exception 'Mastery bank is incomplete for this level';end if;
end $function$;

create function learning_private.master_attempt_view(a learning_private.master_attempts)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',a.id,'kind',a.kind,'scope',a.scope,'level_end',a.level_end,'language',a.language,
   'items',a.items,'answers',a.answers,'total',a.total,'score',a.score,'passed',a.passed,'finished',a.finished_at is not null);
$$;
revoke all on function learning_private.master_attempt_view(learning_private.master_attempts) from public,anon,authenticated;

create function public.study_master_hub()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare learner uuid:=auth.uid(); state learning_private.practice_progress; today date; week date;
begin
 state:=learning_private.require_master(learner);
 today:=(now() at time zone state.study_timezone)::date;
 week:=date_trunc('week',today::timestamp)::date;
 return jsonb_build_object('today',today,'week',week,
 'certificate',(select to_jsonb(c)-'user_id' from learning_private.master_certificates c where c.user_id=learner),
 'daily',(select learning_private.master_attempt_view(a) from learning_private.master_attempts a where a.user_id=learner and a.kind='daily' and a.scope=today::text),
 'challenge',(select learning_private.master_attempt_view(a) from learning_private.master_attempts a where a.user_id=learner and a.kind='challenge' and a.scope=week::text),
 'revision',coalesce((select jsonb_agg(jsonb_build_object('level_end',a.level_end,'finished',a.finished_at is not null,'score',a.score,'total',a.total)) from learning_private.master_attempts a where a.user_id=learner and a.kind='revision'),'[]'::jsonb),
 'recent',coalesce((select jsonb_agg(jsonb_build_object('kind',a.kind,'scope',a.scope,'score',a.score,'total',a.total,'passed',a.passed) order by a.finished_at desc) from
 (select * from learning_private.master_attempts where user_id=learner and kind in ('daily','challenge') and finished_at is not null order by finished_at desc limit 20) a),'[]'::jsonb));
end $$;

create function public.issue_master_certificate()
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); state learning_private.practice_progress; cert learning_private.master_certificates; start_step integer; earned integer; completed date; name text;
begin
 state:=learning_private.require_master(learner);
 select * into cert from learning_private.master_certificates where user_id=learner;
 if found then return to_jsonb(cert)-'user_id';end if;
 select learning_private.step_for_level(coalesce((select result_level from learning_private.placement_attempts where user_id=learner),'Beginner')) into start_step;
 select count(distinct step_number) into earned from learning_private.practice_attempts where user_id=learner and passed is true and finished_at is not null and step_number between start_step and 150;
 if earned<>151-start_step then raise exception 'Assigned completion history is incomplete; certificate cannot be issued';end if;
 select (max(finished_at) at time zone state.study_timezone)::date into completed from learning_private.practice_attempts where user_id=learner and step_number=150 and passed is true;
 select display_name into name from public.learning_plans where user_id=learner;
 insert into learning_private.master_certificates(user_id,learner_name,assigned_start,passed_steps,completed_on)
 values(learner,name,start_step,earned,completed) on conflict(user_id) do nothing;
 select * into strict cert from learning_private.master_certificates where user_id=learner;
 return to_jsonb(cert)-'user_id';
end $$;

create function public.begin_master_practice(mode text, tier integer default 150)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); state learning_private.practice_progress; a learning_private.master_attempts;
 today date; week date; scope_key text; lang text; total_questions integer; n_en integer; n_hi integer;
 previous jsonb; picked_items jsonb; solutions jsonb;
begin
 state:=learning_private.require_master(learner);
 perform pg_advisory_xact_lock(hashtextextended('master-hub:'||learner::text,0));
 if mode is null or mode not in ('daily','challenge','revision') then raise exception 'Invalid practice mode';end if;
 if mode<>'revision' then tier:=150;end if;
 if tier is null or tier not in (10,30,60,100,150) then raise exception 'Invalid revision level';end if;
 today:=(now() at time zone state.study_timezone)::date;week:=date_trunc('week',today::timestamp)::date;
 scope_key:=case when mode='daily' then today::text when mode='challenge' then week::text else tier::text end;
 select * into a from learning_private.master_attempts where user_id=learner and kind=mode and scope=scope_key for update;
 if a.id is not null and (a.finished_at is null or mode<>'revision') then return learning_private.master_attempt_view(a);end if;
 -- Keep at most 30 daily editions, 12 weeks and one revision per tier. Never delete core practice history.
 delete from learning_private.master_attempts where user_id=learner and (
  (kind='daily' and scope<(today-29)::text) or (kind='challenge' and scope<(week-77)::text));
 select coalesce(jsonb_agg(jsonb_build_object('id',i->>'id','prompt',i->>'prompt')),'[]'::jsonb) into previous
 from (select items from learning_private.master_attempts where user_id=learner order by created_at desc limit 12) recent
 cross join lateral jsonb_array_elements(recent.items) i;
 if a.id is not null then delete from learning_private.master_attempts where id=a.id;end if;
 select language into lang from public.learning_plans where user_id=learner;
 total_questions:=case when mode='challenge' then 20 else 10 end;
 n_en:=case lang when 'en' then total_questions when 'both' then total_questions/2 else 0 end;
 n_hi:=total_questions-n_en;
 with candidates as (
   select * from learning_private.mastery_practice_pick(tier,'en',n_en,previous)
   union all select * from learning_private.mastery_practice_pick(tier,'hi',n_hi,previous)
 ), shuffled as (
   select c.id,c.question,c.solution,c.question->>'language' as language,
   learning_private.daily_shuffle(c.question,c.solution,null)||jsonb_build_object('id',c.id) item,
   row_number() over(partition by c.question->>'language' order by random()) rn from candidates c
 )
 select jsonb_agg(item order by rn,language),jsonb_object_agg(id,jsonb_build_object(
  'solution',solution,'explanation',coalesce(question->>'explanation',''),'revision',coalesce(question->>'revision','')))
 into picked_items,solutions from shuffled;
 if jsonb_array_length(coalesce(picked_items,'[]'))<>total_questions or
    (select count(*) from jsonb_object_keys(coalesce(solutions,'{}')))<>total_questions then raise exception 'Master question bank incomplete';end if;
 -- Project any Hindi answer choices while constructing the saved assignment; private key remains separate.
 insert into learning_private.master_attempts(user_id,kind,scope,level_end,language,items,answer_key,total)
 values(learner,mode,scope_key,tier,lang,learning_private.public_practice_items(picked_items,gen_random_uuid()::text),solutions,total_questions)
 returning * into a;
 return learning_private.master_attempt_view(a);
end $$;

create function learning_private.master_attempt_current(a learning_private.master_attempts,state learning_private.practice_progress)
returns boolean language sql stable set search_path='' as $$
 select a.kind='revision' or (a.kind='daily' and a.scope=(now() at time zone state.study_timezone)::date::text)
 or (a.kind='challenge' and a.scope=date_trunc('week',(now() at time zone state.study_timezone)::date::timestamp)::date::text);
$$;
revoke all on function learning_private.master_attempt_current(learning_private.master_attempts,learning_private.practice_progress) from public,anon,authenticated;

create function public.answer_master_practice(attempt_id uuid,question_id text,response jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); state learning_private.practice_progress; a learning_private.master_attempts; key jsonb; result jsonb;
begin
 state:=learning_private.require_master(learner);
 if response is null or octet_length(response::text)>12000 then raise exception 'Invalid answer';end if;
 select * into a from learning_private.master_attempts where id=attempt_id and user_id=learner for update;
 if a.id is null then raise exception 'Attempt unavailable';end if;
 if a.answers ? question_id then return a.answers->question_id;end if;
 if a.finished_at is not null or not learning_private.master_attempt_current(a,state) then raise exception 'This edition ended; open a new session';end if;
 key:=a.answer_key->question_id;
 if key is null then raise exception 'Question is not assigned';end if;
 result:=jsonb_build_object('correct',coalesce(learning_private.grade_item(key->'solution',response),false),
 'solution',key#>'{solution,value}','explanation',key->>'explanation','revision',key->>'revision');
 update learning_private.master_attempts set answers=answers||jsonb_build_object(question_id,result) where id=a.id;
 return result;
end $$;

create function public.finish_master_practice(attempt_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); state learning_private.practice_progress; a learning_private.master_attempts; correct_count integer; did_pass boolean;
begin
 state:=learning_private.require_master(learner);
 select * into a from learning_private.master_attempts where id=attempt_id and user_id=learner for update;
 if a.id is null then raise exception 'Attempt unavailable';end if;
 if a.finished_at is not null then return learning_private.master_attempt_view(a);end if;
 if not learning_private.master_attempt_current(a,state) then raise exception 'This edition ended; open a new session';end if;
 if (select count(*) from jsonb_object_keys(a.answers))<>a.total then raise exception 'Answer every question first';end if;
 select count(*) into correct_count from jsonb_each(a.answers) v where v.value->>'correct'='true';
 did_pass:=correct_count>=ceil(a.total*0.8) and not exists(
  select 1 from jsonb_array_elements(a.items) i group by i->>'language'
  having count(*) filter(where a.answers->(i->>'id')->>'correct'='true')<ceil(count(*)*0.8));
 update learning_private.master_attempts set score=correct_count,passed=did_pass,finished_at=now() where id=a.id returning * into a;
 return learning_private.master_attempt_view(a);
end $$;

revoke all on function public.study_master_hub(),public.issue_master_certificate(),public.begin_master_practice(text,integer),public.answer_master_practice(uuid,text,jsonb),public.finish_master_practice(uuid) from public,anon;
grant execute on function public.study_master_hub(),public.issue_master_certificate(),public.begin_master_practice(text,integer),public.answer_master_practice(uuid,text,jsonb),public.finish_master_practice(uuid) to authenticated;
