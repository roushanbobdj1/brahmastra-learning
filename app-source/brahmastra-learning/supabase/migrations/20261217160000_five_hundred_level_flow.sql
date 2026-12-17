begin;

-- Draft migration: no live practice data is overwritten. The server is closed
-- until the complete initial catalog is reviewed and explicitly enabled.
create table learning_private.level_catalog (
  level_number integer primary key check(level_number>=1),
  category text generated always as (case when level_number<=100 then 'Beginner'
    when level_number<=200 then 'Foundation' when level_number<=300 then 'Intermediate'
    when level_number<=400 then 'Advanced' when level_number<=500 then 'Master' else 'Master Plus' end) stored,
  category_level integer generated always as (case when level_number<=500 then ((level_number-1)%100)+1 else level_number-500 end) stored,
  entry_grade text generated always as ('Class 5+'::text) stored,
  assessment text generated always as (case when level_number%100=0 then 'mastery'
    when level_number%10=0 then 'revision' else 'practice' end) stored,
  curriculum jsonb not null default '{}'::jsonb,
  released_on date,
  ready boolean not null default false
);
insert into learning_private.level_catalog(level_number) select generate_series(1,500);

create table learning_private.level_path_settings (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  generation_enabled boolean not null default false
);
insert into learning_private.level_path_settings default values;

-- format is the pedagogical question type; type is its answer control/grade type.
create table learning_private.level_question_bank (
  id text primary key,
  language text not null check(language in ('en','hi')),
  question jsonb not null,
  solution jsonb not null,
  reviewed boolean not null default false,
  review_method text,
  semantic_key text,
  reviewed_at timestamptz,
  check (not reviewed or (review_method is not null and semantic_key is not null and reviewed_at is not null)),
  check(question->>'language'=language)
);
create unique index level_semantic_unique on learning_private.level_question_bank(language,semantic_key) where reviewed;
create table learning_private.level_questions (
  level_number integer not null references learning_private.level_catalog(level_number),
  language text not null check(language in ('en','hi')),
  position integer not null check(position>=1),
  question_id text not null unique references learning_private.level_question_bank(id),
  primary key(level_number,language,position)
);
create table learning_private.level_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  current_level integer not null default 1 check(current_level>=1),
  updated_at timestamptz not null default now()
);
create table learning_private.level_migration_log (
  user_id uuid primary key references auth.users(id) on delete cascade,
  legacy_state jsonb,
  mapped_level integer not null,
  mapping_version integer not null default 1,
  migrated_at timestamptz not null default now()
);
create table learning_private.level_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  level_number integer not null references learning_private.level_catalog(level_number),
  language text not null check(language in ('en','hi','both')),
  items jsonb not null check(jsonb_typeof(items)='array' and jsonb_array_length(items)=20),
  answer_key jsonb not null,
  answers jsonb not null default '{}'::jsonb,
  score integer,
  passed boolean,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index level_one_active_attempt on learning_private.level_attempts(user_id) where finished_at is null;
create index level_attempts_recent on learning_private.level_attempts(user_id,level_number,created_at desc);
create table learning_private.level_skill_stats (
  user_id uuid not null references auth.users(id) on delete cascade,
  language text not null check(language in ('en','hi')),
  skill text not null,
  seen integer not null default 0,
  correct integer not null default 0,
  last_feedback jsonb,
  primary key(user_id,language,skill)
);
-- A separate durable generation queue cannot run while paused.
create table learning_private.level_generation_jobs (
  id uuid primary key default gen_random_uuid(),
  level_number integer not null references learning_private.level_catalog,
  language text not null check(language in ('en','hi')),
  format text not null,
  requested integer not null check(requested between 1 and 8),
  status text not null default 'working' check(status in ('working','review','reviewing','done','failed','quota_wait')),
  drafts jsonb,
  generated integer not null default 0,
  rejected integer not null default 0,
  reviewed integer not null default 0,
  published integer not null default 0,
  retry_at timestamptz not null default now(),
  started_at timestamptz not null default now(),
  error_code text
);
create index level_job_retry on learning_private.level_generation_jobs(status,retry_at);

do $$declare t text; begin
 foreach t in array array['level_catalog','level_path_settings','level_question_bank','level_questions','level_progress','level_migration_log','level_attempts','level_skill_stats','level_generation_jobs'] loop
  execute format('alter table learning_private.%I enable row level security',t);
  execute format('revoke all on learning_private.%I from public,anon,authenticated',t);
 end loop;
end$$;

create function learning_private.level_mix()
returns table(format text,qty integer,en_qty integer) language sql immutable rows 10 set search_path='' as $$
 values ('mcq',4,2),('fill',3,2),('find_mistake',2,1),('correction',2,1),
 ('arrangement',2,1),('vocabulary',2,1),('matching',1,0),
 ('transformation',1,1),('reading',2,1),('sentence_creation',1,0);
$$;

-- Conservative mapping: preserve the position inside the former category.
-- A mapped starting point is not a claim that the skipped new assessments were passed.
create function learning_private.map_legacy_level(s integer,placed boolean)
returns integer language sql immutable set search_path='' as $$
 select case when not coalesce(placed,false) or s is null then 1
  when s<=10 then 1+(greatest(1,s)-1)*100/10
  when s<=30 then 101+(s-11)*100/20
  when s<=60 then 201+(s-31)*100/30
  when s<=100 then 301+(s-61)*100/40
  when s<=150 then 401+(s-101)*100/50 else 501 end;
$$;
create function learning_private.ensure_level_progress(learner uuid)
returns void language plpgsql security definer set search_path='' as $$
declare legacy jsonb; mapped integer;
begin
 perform pg_advisory_xact_lock(hashtextextended('level:'||learner::text,0));
 if exists(select 1 from learning_private.level_progress where user_id=learner) then return; end if;
 select to_jsonb(p) into legacy from learning_private.practice_progress p where p.user_id=learner;
 mapped:=learning_private.map_legacy_level((legacy->>'current_step')::int,(legacy->>'placed')::boolean);
 insert into learning_private.level_migration_log(user_id,legacy_state,mapped_level)
 values(learner,legacy,mapped) on conflict do nothing;
 insert into learning_private.level_progress(user_id,current_level)
 select learner,mapped_level from learning_private.level_migration_log where user_id=learner on conflict do nothing;
end$$;
create function public.level_path_enabled() returns boolean language sql stable security definer set search_path='' as $$
 select enabled from learning_private.level_path_settings where singleton;
$$;
create function learning_private.require_level_path(learner uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform learning_private.require_learner(learner);
 if not public.level_path_enabled() then raise exception 'New practice path is not released'; end if;
end$$;

-- Strip all answer/explanation data before delivering a question. Only the
-- controls and the reading passage are returned; answer keys remain snapshots.
create function learning_private.level_public_item(q jsonb)
returns jsonb language sql immutable set search_path='' as $$
 select jsonb_strip_nulls(jsonb_build_object('language',q->'language','type',q->'type',
 'format',q->'format','prompt',q->'prompt','skill',q->'skill','passage',q->'passage',
 'options',q->'options','left',q->'left','right',q->'right','tiles',q->'tiles'));
$$;

-- Structural checks are necessary for publication but do not replace review.
create function learning_private.level_question_valid(q jsonb,s jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare f text:=q->>'format'; t text:=q->>'type'; fld text; n int;
begin
 if jsonb_typeof(q) is distinct from 'object' or jsonb_typeof(s) is distinct from 'object' then return false; end if;
 if f is null or f not in (select format from learning_private.level_mix()) or t is null
 or q->>'language' is null or q->>'language' not in ('en','hi') or s->>'type' is distinct from t then return false; end if;
 if length(trim(coalesce(q->>'prompt',''))) not between 12 and 1000 then return false; end if;
 foreach fld in array array['skill','explanation','rule','rule_usage','method','common_mistake','trick'] loop
  if jsonb_typeof(q->fld) is distinct from 'string' or length(trim(q->>fld))<3 then return false; end if;
 end loop;
 if jsonb_typeof(q->'examples') is distinct from 'array' then return false; end if;
 if jsonb_array_length(q->'examples')<>2 or exists(select 1 from jsonb_array_elements(q->'examples') x where jsonb_typeof(x)<>'string' or length(trim(x#>>'{}'))<5)
 or q->'examples'->>0=q->'examples'->>1 then return false; end if;
 if f='reading' and length(trim(coalesce(q->>'passage','')))<30 then return false; end if;
 if f='arrangement' then
  if t<>'arrangement' or jsonb_typeof(q->'tiles') is distinct from 'array' or jsonb_typeof(s->'value') is distinct from 'array' then return false; end if;
  return jsonb_array_length(q->'tiles')>=3 and
   (select jsonb_agg(x order by x) from jsonb_array_elements(q->'tiles') x)=(select jsonb_agg(x order by x) from jsonb_array_elements(s->'value') x);
 elsif f='matching' then
  if t<>'matching' or jsonb_typeof(q->'left') is distinct from 'array' or jsonb_typeof(q->'right') is distinct from 'array' or jsonb_typeof(s->'value') is distinct from 'object' then return false; end if;
  n:=jsonb_array_length(q->'left');
  return n between 3 and 6 and jsonb_array_length(q->'right')=n
   and (select count(distinct x) from jsonb_array_elements_text(q->'left') x)=n
   and (select count(distinct x) from jsonb_array_elements_text(q->'right') x)=n
   and (select jsonb_agg(x order by x) from jsonb_array_elements_text(q->'left') x)=(select jsonb_agg(k order by k) from jsonb_object_keys(s->'value') k)
   and (select jsonb_agg(x order by x) from jsonb_array_elements_text(q->'right') x)=(select jsonb_agg(v order by v) from jsonb_each_text(s->'value') x(k,v));
 elsif f in ('fill','transformation','sentence_creation') then
  if t<>'fill' then return false; end if;
  if jsonb_typeof(s->'variants') is distinct from 'array' or jsonb_typeof(s->'value') is distinct from 'string' then return false; end if;
  return jsonb_array_length(s->'variants')>0 and s->'variants' @> jsonb_build_array(s->'value')
    and not exists(select 1 from jsonb_array_elements(s->'variants') x where jsonb_typeof(x)<>'string' or length(trim(x#>>'{}'))=0)
    and not (q ? 'options');
 else
  if f='sentence_creation' or t<>'mcq' or jsonb_typeof(q->'options') is distinct from 'array' or jsonb_typeof(s->'value') is distinct from 'string' then return false; end if;
  return jsonb_array_length(q->'options')=4 and
    (select count(distinct lower(trim(x))) from jsonb_array_elements_text(q->'options') x)=4
    and not exists(select 1 from jsonb_array_elements(q->'options') x where jsonb_typeof(x)<>'string' or length(trim(x#>>'{}'))=0)
    and q->'options' @> jsonb_build_array(s->'value');
 end if;
end$$;
-- Validate reviewed rows at the write boundary once. Selection must not run
-- JSON validation against 40+ questions for every learner.
alter table learning_private.level_question_bank add constraint level_reviewed_shape
 check(not reviewed or learning_private.level_question_valid(question,solution) is true);
create function learning_private.level_prompt_key(q jsonb) returns text language sql immutable set search_path='' as $$
 select regexp_replace(regexp_replace(lower(normalize(coalesce(q->>'prompt','')||' '||coalesce(q->>'passage',''),NFC)),'[0-9०-९]+','#','g'),'[[:punct:][:space:]]+',' ','g');
$$;
create unique index level_reviewed_prompt_unique on learning_private.level_question_bank(language,md5(learning_private.level_prompt_key(question))) where reviewed;

-- A ready level must support two completely different single-language attempts
-- with the entire exact format mix; this also covers either Both allocation.
create function public.publish_level(level_key integer, release_day date default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare l text; m record;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 perform pg_advisory_xact_lock(501);
 if not exists(select 1 from learning_private.level_catalog where level_number=level_key
  and curriculum ? 'en' and curriculum ? 'hi') then raise exception 'Curriculum not prepared'; end if;
 for l in select unnest(array['en','hi']) loop
  for m in select * from learning_private.level_mix() loop
   if (select count(*) from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
    where a.level_number=level_key and a.language=l and b.language=l and b.reviewed
     and b.question->>'format'=m.format and learning_private.level_question_valid(b.question,b.solution)) < 2*m.qty
   then raise exception 'Level % lacks reviewed % % questions (need %)',level_key,l,m.format,2*m.qty; end if;
  end loop;
  -- Every topic in a checkpoint's declared scope must occur in its bank.
  if exists(select 1 from learning_private.level_catalog c
    where c.level_number between (select (curriculum->>'reviewFrom')::int from learning_private.level_catalog where level_number=level_key) and level_key
    and not exists(select 1 from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
      where a.level_number=level_key and a.language=l and b.language=l and b.reviewed
      and b.question->>'skill'=c.curriculum->l->>'topic'
      and learning_private.level_question_valid(b.question,b.solution)))
  then raise exception 'Level % lacks coverage of the % curriculum scope',level_key,l; end if;
 end loop;
 update learning_private.level_catalog set ready=true,released_on=coalesce(released_on,release_day,current_date) where level_number=level_key;
 return true;
end$$;
create function public.set_level_path_release(active boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 if active and (select count(*) from learning_private.level_catalog where level_number<=500 and ready)<>500
 then raise exception 'All 500 initial levels must be ready before release'; end if;
 update learning_private.level_path_settings set enabled=active where singleton;
end$$;

-- No per-day cap: creation remains separate from publication and serialized.
create function public.create_master_plus_level(release_day date default current_date)
returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
 perform pg_advisory_xact_lock(501);
 select greatest(coalesce(max(level_number),500),500)+1 into n from learning_private.level_catalog;
 insert into learning_private.level_catalog(level_number,curriculum)
 select n,curriculum||jsonb_build_object('difficulty',n,'reviewFrom',case when n%100=0 then greatest(501,n-99) when n%10=0 then greatest(501,n-9) else n end,'reviewThrough',n,
 'extensionObjective','Apply professional grammar and language proficiency in a novel multi-sentence context; increase complexity relative to the previous level.')
 from learning_private.level_catalog where level_number=491+((n-501)%10);
 return n;
end$$;

create function public.level_overview()
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); p learning_private.level_progress;
 a learning_private.level_attempts; l learning_private.level_catalog; stats jsonb; weak jsonb;
begin
 perform learning_private.require_level_path(learner);
 perform learning_private.ensure_level_progress(learner);
 select * into p from learning_private.level_progress where user_id=learner;
 select * into l from learning_private.level_catalog where level_number=p.current_level;
 select * into a from learning_private.level_attempts where user_id=learner and level_number=p.current_level
  order by (finished_at is null) desc,created_at desc,id desc limit 1;
 select jsonb_build_object('answered',coalesce(sum(seen),0),
  'accuracy',case when sum(seen)>0 then round(100.0*sum(correct)/sum(seen),1) else null end) into stats
 from learning_private.level_skill_stats where user_id=learner;
 -- independently count passed attempts; migrated progress is displayed separately
 stats:=coalesce(stats,'{}')||jsonb_build_object('passed',(select count(*) from learning_private.level_attempts where user_id=learner and passed));
 select coalesce(jsonb_agg(to_jsonb(w)),'[]'::jsonb) into weak from (
  select language,skill,seen,correct,last_feedback from learning_private.level_skill_stats
  where user_id=learner and correct<seen and correct*100<seen*80 order by (seen-correct) desc,language,skill limit 8) w;
 return jsonb_build_object('level',p.current_level,'category',coalesce(l.category,'Master Plus'),
  'categoryLevel',coalesce(l.category_level,p.current_level-500),'entryGrade','Class 5+',
  'assessment',coalesce(l.assessment,'practice'),'curriculum',coalesce(l.curriculum,'{}'),
  'ready',coalesce(l.ready,false),'masterPlus',p.current_level>500,'nextLevel',p.current_level+1,
  'nextReady',coalesce((select ready from learning_private.level_catalog where level_number=p.current_level+1),false),
  'generationStatus',case when l.ready then 'ready' when not (select generation_enabled from learning_private.level_path_settings where singleton) then 'paused'
   when exists(select 1 from learning_private.level_generation_jobs where level_number=p.current_level and status='quota_wait' and retry_at>now()) then 'quota_wait' else 'preparing' end,
  'stats',stats,'weakTopics',weak,'mappedLevel',(select mapped_level from learning_private.level_migration_log where user_id=learner),
  'attempt',case when a.id is null then null else jsonb_build_object('id',a.id,'language',a.language,'items',a.items,
   'answers',a.answers,'score',a.score,'passed',a.passed,'finished',a.finished_at is not null) end);
end$$;

create function public.begin_level()
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); p learning_private.level_progress; lang text; prior learning_private.level_attempts; selected jsonb; prior_ids text[];
begin
 perform learning_private.require_level_path(learner);
 perform learning_private.ensure_level_progress(learner);
 select * into p from learning_private.level_progress where user_id=learner for update;
 if not exists(select 1 from learning_private.level_catalog where level_number=p.current_level and ready) then return public.level_overview(); end if;
 select * into prior from learning_private.level_attempts where user_id=learner and level_number=p.current_level order by created_at desc,id desc limit 1;
 if prior.id is not null and prior.finished_at is null then return public.level_overview(); end if;
 select language into lang from public.learning_plans where user_id=learner;
 if prior.id is not null then lang:=prior.language; end if;
 if lang is null or lang not in ('en','hi','both') then raise exception 'Choose a language'; end if;
 select coalesce(array_agg(i->>'id'),'{}'::text[]) into prior_ids from jsonb_array_elements(coalesce(prior.items,'[]')) i;
 with quotas as (
  select m.format,k.language,case when lang<>'both' then m.qty
    when (k.language='en')=(p.current_level%2=1) then m.en_qty else m.qty-m.en_qty end qty
  from learning_private.level_mix() m cross join (values('en'),('hi')) k(language)
  where lang='both' or lang=k.language
 ), picked as (
  select b.id,b.question,b.solution from quotas q cross join lateral (
   select b.id,b.question,b.solution
   from learning_private.level_questions a join learning_private.level_question_bank b on b.id=a.question_id
   left join learning_private.level_skill_stats st on st.user_id=learner and st.language=b.language and st.skill=b.question->>'skill'
   where a.level_number=p.current_level and a.language=q.language and b.language=q.language and b.reviewed
    and b.question->>'format'=q.format
   order by b.id=any(prior_ids),
    coalesce(st.seen-st.correct,0) desc,random() limit q.qty
  ) b
 ), public_items as (
  select learning_private.level_public_item(learning_private.daily_shuffle(question,solution,null))||jsonb_build_object('id',id) item from picked
 ) select jsonb_agg(item order by random()) into selected from public_items;
 if jsonb_array_length(coalesce(selected,'[]'))<>20 then raise exception 'Reviewed bank is incomplete'; end if;
 insert into learning_private.level_attempts(user_id,level_number,language,items,answer_key)
 select learner,p.current_level,lang,selected,jsonb_object_agg(i->>'id',jsonb_build_object('question',b.question,'solution',b.solution))
 from jsonb_array_elements(selected) i join learning_private.level_question_bank b on b.id=i->>'id';
 return public.level_overview();
end$$;

create function public.answer_level(attempt_id uuid,question_id text,response jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); a learning_private.level_attempts; k jsonb; q jsonb; result jsonb; correct boolean;
begin
 perform learning_private.require_level_path(learner);
 select * into a from learning_private.level_attempts where id=attempt_id and user_id=learner for update;
 if not found then raise exception 'No active level'; end if;
 if a.answers ? question_id then return a.answers->question_id; end if;
 if a.finished_at is not null then raise exception 'Attempt finished'; end if;
 k:=a.answer_key->question_id;
 if k is null or not exists(select 1 from jsonb_array_elements(a.items) i where i->>'id'=question_id) then raise exception 'Question is not assigned'; end if;
 if pg_column_size(response)>10000 then raise exception 'Answer too long'; end if;
 q:=k->'question'; correct:=coalesce(learning_private.grade_item(k->'solution',response),false);
 result:=jsonb_build_object('correct',correct,'solution',k#>'{solution,value}','explanation',q->'explanation',
  'rule',q->'rule','rule_usage',q->'rule_usage','method',q->'method','examples',q->'examples',
  'common_mistake',q->'common_mistake','trick',q->'trick','revision',q->'trick');
 update learning_private.level_attempts set answers=answers||jsonb_build_object(question_id,result) where id=a.id;
 insert into learning_private.level_skill_stats(user_id,language,skill,seen,correct,last_feedback)
 values(learner,q->>'language',q->>'skill',1,correct::int,case when not correct then result else null end)
 on conflict(user_id,language,skill) do update set seen=level_skill_stats.seen+1,
 correct=level_skill_stats.correct+excluded.correct,last_feedback=coalesce(excluded.last_feedback,level_skill_stats.last_feedback);
 return result;
end$$;
create function public.submit_level(attempt_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); a learning_private.level_attempts; p learning_private.level_progress; n integer; pass boolean;
begin
 perform learning_private.require_level_path(learner);
 perform learning_private.ensure_level_progress(learner);
 select * into a from learning_private.level_attempts where id=attempt_id and user_id=learner for update;
 if not found then raise exception 'Attempt not found'; end if;
 if a.finished_at is not null then return public.level_overview(); end if;
 select * into p from learning_private.level_progress where user_id=learner for update;
 if a.level_number<>p.current_level then raise exception 'Level has changed'; end if;
 if (select count(*) from jsonb_object_keys(a.answers))<>20 then raise exception 'Answer all 20 questions'; end if;
 select count(*) into n from jsonb_each(a.answers) x where x.value->>'correct'='true';
 pass:=n>=16 and (a.language<>'both' or not exists(select 1 from jsonb_array_elements(a.items) i group by i->>'language'
  having count(*)<>10 or count(*) filter(where a.answers->(i->>'id')->>'correct'='true')<8));
 update learning_private.level_attempts set score=n,passed=pass,finished_at=now() where id=a.id;
 if pass then update learning_private.level_progress set current_level=current_level+1,updated_at=now() where user_id=learner; end if;
 return public.level_overview();
end$$;

revoke all on function public.create_master_plus_level(date),public.publish_level(integer,date),public.set_level_path_release(boolean),
 public.level_path_enabled(),public.level_overview(),public.begin_level(),public.answer_level(uuid,text,jsonb),public.submit_level(uuid)
 from public,anon,authenticated;
grant execute on function public.create_master_plus_level(date),public.publish_level(integer,date),public.set_level_path_release(boolean) to service_role;
grant execute on function public.level_path_enabled(),public.level_overview(),public.begin_level(),public.answer_level(uuid,text,jsonb),public.submit_level(uuid) to authenticated;
revoke all on function learning_private.level_mix(),learning_private.map_legacy_level(integer,boolean),learning_private.ensure_level_progress(uuid),
 learning_private.require_level_path(uuid),learning_private.level_public_item(jsonb),learning_private.level_question_valid(jsonb,jsonb),
 learning_private.level_prompt_key(jsonb) from public,anon,authenticated;
commit;
