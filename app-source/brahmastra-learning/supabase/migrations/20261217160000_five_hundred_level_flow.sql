begin;

-- The new path stays closed until reviewed questions are assigned. This
-- migration adds no questions and does not change the current practice path.
create table learning_private.level_catalog (
  level_number integer primary key check (level_number >= 1),
  category text generated always as (case
    when level_number <= 100 then 'Beginner'
    when level_number <= 200 then 'Foundation'
    when level_number <= 300 then 'Intermediate'
    when level_number <= 400 then 'Advanced'
    when level_number <= 500 then 'Master' else 'Master Plus' end) stored,
  category_level integer generated always as (case when level_number<=500
    then ((level_number-1)%100)+1 else level_number-500 end) stored,
  entry_grade text generated always as (case when level_number<=20
    then 'Class 3-4' else 'Class 5+' end) stored,
  released_on date,
  ready boolean not null default false,
  check (level_number <= 500 or released_on is not null)
);
insert into learning_private.level_catalog(level_number)
  select generate_series(1,500);
create unique index level_catalog_one_master_plus_per_day
  on learning_private.level_catalog(released_on) where level_number > 500;
alter table learning_private.level_catalog enable row level security;
revoke all on learning_private.level_catalog from public,anon,authenticated;

create table learning_private.level_question_bank (
  id text primary key,
  language text not null check(language in ('en','hi')),
  question jsonb not null,
  solution jsonb not null,
  reviewed boolean not null default false,
  check(question ? 'prompt' and question ? 'type' and question ? 'explanation'
    and question ? 'revision' and question ? 'rule' and question ? 'rule_usage')
);
alter table learning_private.level_question_bank enable row level security;
revoke all on learning_private.level_question_bank from public,anon,authenticated;

create table learning_private.level_questions (
  level_number integer not null references learning_private.level_catalog(level_number),
  language text not null check (language in ('en','hi')),
  position integer not null check (position between 1 and 20),
  question_id text not null references learning_private.level_question_bank(id),
  primary key(level_number,language,position),
  unique(level_number,language,question_id)
);
alter table learning_private.level_questions enable row level security;
revoke all on learning_private.level_questions from public,anon,authenticated;

create table learning_private.level_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  current_level integer not null default 1 check(current_level >= 1),
  updated_at timestamptz not null default now()
);
alter table learning_private.level_progress enable row level security;
revoke all on learning_private.level_progress from public,anon,authenticated;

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
create unique index level_one_active_attempt on learning_private.level_attempts(user_id)
  where finished_at is null;
create index level_attempts_recent on learning_private.level_attempts(user_id,level_number,created_at desc);
alter table learning_private.level_attempts enable row level security;
revoke all on learning_private.level_attempts from public,anon,authenticated;

-- Reserve one Master Plus level per day before its questions are assigned.
create function public.create_master_plus_level(release_day date default current_date)
returns integer language plpgsql security definer set search_path='' as $$
declare next_level integer;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
  if release_day is null or release_day>current_date then raise exception 'Invalid release day'; end if;
  perform pg_advisory_xact_lock(501);
  select coalesce(max(level_number),500)+1 into next_level
    from learning_private.level_catalog;
  insert into learning_private.level_catalog(level_number,released_on)
    values(next_level,release_day);
  return next_level;
end;
$$;

-- Readiness requires a complete 20-question bank in both languages.
create function public.publish_level(level_key integer, release_day date default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare language_key text;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
  if level_key is null or level_key < 1 then raise exception 'Invalid level'; end if;
  if not exists(select 1 from learning_private.level_catalog
    where level_number=level_key and (level_number<=500 or released_on<=current_date)) then
    raise exception 'Level is not scheduled';
  end if;
  if release_day is not null then
    raise exception 'Release day is set when creating a Master Plus level';
  end if;
  for language_key in select unnest(array['en','hi']) loop
    if (select count(*) from learning_private.level_questions q
      join learning_private.level_question_bank b on b.id=q.question_id
      where q.level_number=level_key and q.language=language_key
        and b.language=language_key and b.reviewed)=20 is false then
      raise exception 'Level % lacks 20 reviewed % questions',level_key,language_key;
    end if;
  end loop;
  update learning_private.level_catalog set ready=true where level_number=level_key;
  return true;
end;
$$;

create function public.level_overview()
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); progress learning_private.level_progress;
  current_attempt learning_private.level_attempts; level_row learning_private.level_catalog;
begin
  perform learning_private.require_learner(learner);
  insert into learning_private.level_progress(user_id) values(learner) on conflict do nothing;
  select * into progress from learning_private.level_progress where user_id=learner;
  select * into level_row from learning_private.level_catalog where level_number=progress.current_level;
  select * into current_attempt from learning_private.level_attempts
    where user_id=learner and level_number=progress.current_level
    order by (finished_at is null) desc,created_at desc limit 1;
  return jsonb_build_object('level',progress.current_level,'category',coalesce(level_row.category,'Master Plus'),
    'categoryLevel',coalesce(level_row.category_level,progress.current_level-500),
    'entryGrade',coalesce(level_row.entry_grade,'Class 5+'),
    'ready',coalesce(level_row.ready,false),'masterPlus',progress.current_level>500,
    'attempt',case when current_attempt.id is null then null else jsonb_build_object(
      'id',current_attempt.id,'language',current_attempt.language,
      'items',current_attempt.items,'answers',current_attempt.answers,
      'score',current_attempt.score,'passed',current_attempt.passed,
      'finished',current_attempt.finished_at is not null) end);
end;
$$;

create function public.begin_level()
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); progress learning_private.level_progress;
  plan_language text; prior learning_private.level_attempts; selected jsonb;
begin
  perform learning_private.require_learner(learner);
  perform pg_advisory_xact_lock(hashtextextended('level:'||learner::text,0));
  insert into learning_private.level_progress(user_id) values(learner) on conflict do nothing;
  select * into progress from learning_private.level_progress where user_id=learner for update;
  if not exists(select 1 from learning_private.level_catalog
    where level_number=progress.current_level and ready and
      (level_number<=500 or released_on<=current_date)) then
    return public.level_overview();
  end if;
  select language into plan_language from public.learning_plans where user_id=learner;
  if plan_language not in ('en','hi','both') then raise exception 'Choose a language'; end if;
  select * into prior from learning_private.level_attempts where user_id=learner
    and level_number=progress.current_level order by created_at desc limit 1;
  if prior.id is not null and prior.finished_at is null then return public.level_overview(); end if;
  -- A language preference change takes effect on the next level. A retry
  -- must preserve the failed attempt's exact 20-question set.
  if prior.id is not null then plan_language:=prior.language; end if;
  -- Retry keeps the exact question IDs. Only their order and choices change.
  with chosen as (
    select q.question_id,b.question,b.solution from learning_private.level_questions q
      join learning_private.level_question_bank b on b.id=q.question_id
      where q.level_number=progress.current_level and b.reviewed and
        ((plan_language='both' and q.position<=10) or
         (plan_language<>'both' and q.language=plan_language)) and
        (plan_language='both' or q.language=plan_language) and
        (prior.id is null or exists(select 1 from jsonb_array_elements(prior.items) i
          where i->>'id'=q.question_id))
  ), shuffled as (
    select learning_private.daily_shuffle(question,solution,
      (select i from jsonb_array_elements(coalesce(prior.items,'[]'::jsonb)) i
       where i->>'id'=question_id limit 1))||jsonb_build_object('id',question_id) item
    from chosen
  ) select jsonb_agg(item order by random()) into selected from shuffled;
  if jsonb_array_length(coalesce(selected,'[]'::jsonb))<>20 then
    raise exception 'Level bank is incomplete';
  end if;
  insert into learning_private.level_attempts(user_id,level_number,language,items,answer_key)
    select learner,progress.current_level,plan_language,selected,
      jsonb_object_agg(i->>'id',jsonb_build_object('question',b.question,'solution',b.solution))
    from jsonb_array_elements(selected) i
      join learning_private.level_question_bank b on b.id=i->>'id';
  return public.level_overview();
end;
$$;

create function public.answer_level(attempt_id uuid,question_id text,response jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); attempt learning_private.level_attempts;
  assigned jsonb; result jsonb;
begin
  perform learning_private.require_learner(learner);
  select * into attempt from learning_private.level_attempts
    where id=attempt_id and user_id=learner and finished_at is null for update;
  if not found then raise exception 'No active level'; end if;
  if attempt.answers ? question_id then return attempt.answers->question_id; end if;
  if not exists(select 1 from jsonb_array_elements(attempt.items) i where i->>'id'=question_id) then
    raise exception 'Question is not assigned';
  end if;
  assigned:=attempt.answer_key->question_id;
  result:=jsonb_build_object('correct',learning_private.grade_item(assigned->'solution',response),
    'solution',assigned#>'{solution,value}','explanation',assigned#>>'{question,explanation}',
    'revision',assigned#>>'{question,revision}','rule',assigned#>>'{question,rule}',
    'rule_usage',assigned#>>'{question,rule_usage}');
  update learning_private.level_attempts set answers=answers||jsonb_build_object(question_id,result)
    where id=attempt.id;
  return result;
end;
$$;

create function public.submit_level(attempt_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); attempt learning_private.level_attempts;
  progress learning_private.level_progress; correct_count integer; did_pass boolean;
begin
  perform learning_private.require_learner(learner);
  perform pg_advisory_xact_lock(hashtextextended('level:'||learner::text,0));
  select * into attempt from learning_private.level_attempts where id=attempt_id and user_id=learner for update;
  if not found then raise exception 'Attempt not found'; end if;
  if attempt.finished_at is not null then return public.level_overview(); end if;
  select * into progress from learning_private.level_progress where user_id=learner for update;
  if attempt.level_number<>progress.current_level then raise exception 'Level has changed'; end if;
  if (select count(*) from jsonb_object_keys(attempt.answers))<>20 then raise exception 'Answer all 20 questions'; end if;
  select count(*) into correct_count from jsonb_each(attempt.answers) a where a.value->>'correct'='true';
  did_pass:=correct_count>=18;
  if attempt.language='both' then
    did_pass:=did_pass and not exists(select 1 from jsonb_array_elements(attempt.items) i
      group by i->>'language' having count(*) filter(where
        attempt.answers->(i->>'id')->>'correct'='true')<9);
  end if;
  update learning_private.level_attempts set score=correct_count,passed=did_pass,finished_at=now()
    where id=attempt.id;
  if did_pass then update learning_private.level_progress
    set current_level=current_level+1,updated_at=now() where user_id=learner; end if;
  return public.level_overview();
end;
$$;

revoke all on function public.create_master_plus_level(date),public.publish_level(integer,date),public.level_overview(),
  public.begin_level(),public.answer_level(uuid,text,jsonb),public.submit_level(uuid)
  from public,anon,authenticated;
grant execute on function public.create_master_plus_level(date),public.publish_level(integer,date) to service_role;
grant execute on function public.level_overview(),public.begin_level(),
  public.answer_level(uuid,text,jsonb),public.submit_level(uuid) to authenticated;

commit;
