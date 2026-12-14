begin;

-- The bank and answer keys are deliberately outside public. Learners only see
-- snapshots returned by the functions below; no table grants are made here.
create table learning_private.practice_bank (
  id text primary key,
  step_number integer not null check (step_number between 1 and 150),
  language text not null check (language in ('en','hi')),
  question jsonb not null,
  solution jsonb not null,
  source text not null default 'starter',
  published boolean not null default true,
  unique (step_number,language,id),
  check (question ? 'prompt' and question ? 'type' and question ? 'explanation' and question ? 'revision')
);
create index practice_bank_step on learning_private.practice_bank(step_number,language) where published;
alter table learning_private.practice_bank enable row level security;

create table learning_private.practice_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  placed boolean not null default false,
  current_step integer not null check (current_step between 1 and 151),
  study_timezone text not null,
  last_advanced date,
  updated_at timestamptz not null default now()
);
alter table learning_private.practice_progress enable row level security;

create table learning_private.placement_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  selected_level text not null,
  items jsonb not null,
  answers jsonb not null default '{}'::jsonb,
  finished_at timestamptz,
  score integer,
  result_level text,
  created_at timestamptz not null default now()
);
alter table learning_private.placement_attempts enable row level security;

create table learning_private.practice_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  study_day date not null,
  step_number integer not null check (step_number between 1 and 150),
  attempt_number integer not null,
  items jsonb not null,
  answers jsonb not null default '{}'::jsonb,
  total integer not null check (total in (10,15,20,30,45,60)),
  score integer,
  passed boolean,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id,study_day,attempt_number)
);
create index practice_attempts_user_day on learning_private.practice_attempts(user_id,study_day,created_at desc);
alter table learning_private.practice_attempts enable row level security;

create or replace function learning_private.step_for_level(level_key text)
returns integer language sql immutable set search_path = '' as $$
  select case level_key when 'Beginner' then 1 when 'Foundation' then 11
    when 'Intermediate' then 31 when 'Advanced' then 61 when 'Master' then 101 end;
$$;

create or replace function learning_private.level_for_step(step_key integer)
returns text language sql immutable set search_path = '' as $$
  select case when step_key<=10 then 'Beginner' when step_key<=30 then 'Foundation'
    when step_key<=60 then 'Intermediate' when step_key<=100 then 'Advanced'
    when step_key<=150 then 'Master' else 'Complete' end;
$$;

create or replace function learning_private.lower_level(level_key text)
returns text language sql immutable set search_path = '' as $$
  select case level_key when 'Master' then 'Advanced' when 'Advanced' then 'Intermediate'
    when 'Intermediate' then 'Foundation' else 'Beginner' end;
$$;

create or replace function learning_private.public_item(raw_item jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select raw_item - 'solution' - 'variants' - 'answer' - 'explanation' - 'revision';
$$;

create or replace function learning_private.grade_item(solution jsonb, response jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case when solution->>'type' = 'mcq' then response->>'value' = solution->>'value'
    when solution->>'type' in ('fill','translation','meaning') then
      lower(regexp_replace(trim(coalesce(response->>'value','')), '\s+', ' ', 'g')) in
      (select lower(regexp_replace(trim(value), '\s+', ' ', 'g'))
       from jsonb_array_elements_text(solution->'variants') value)
    when solution->>'type' in ('matching','arrangement') then response->'value' = solution->'value'
    else false end;
$$;

create or replace function public.practice_overview()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  today date; latest learning_private.practice_attempts; placement learning_private.placement_attempts;
begin
  perform learning_private.require_learner(learner);
  select * into plan from public.learning_plans where user_id=learner;
  insert into learning_private.practice_progress(user_id,placed,current_step,study_timezone)
    values (learner,plan.start_level='Beginner',learning_private.step_for_level(plan.start_level),
      coalesce((select timezone from public.profiles where user_id=learner),'Asia/Kolkata'))
    on conflict (user_id) do nothing;
  select * into state from learning_private.practice_progress where user_id=learner;
  today := (now() at time zone state.study_timezone)::date;
  select * into placement from learning_private.placement_attempts where user_id=learner;
  select * into latest from learning_private.practice_attempts where user_id=learner and study_day=today
    order by attempt_number desc limit 1;
  return jsonb_build_object('placed',state.placed,'step',state.current_step,
    'level',learning_private.level_for_step(state.current_step),'today',today,
    'last_advanced',state.last_advanced,
    'placement',case when placement.user_id is null then null else jsonb_build_object(
      'items',(select coalesce(jsonb_agg(learning_private.public_item(item) order by ord),'[]'::jsonb)
        from jsonb_array_elements(placement.items) with ordinality x(item,ord)),
      'answers',placement.answers,'score',placement.score,'result_level',placement.result_level) end,
    'attempt',case when latest.id is null then null else jsonb_build_object(
      'id',latest.id,'step',latest.step_number,'items',latest.items,'answers',latest.answers,
      'score',latest.score,'passed',latest.passed,'finished',latest.finished_at is not null) end);
end;
$$;

create or replace function public.begin_placement()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  selected jsonb; needed integer; en_count integer; hi_count integer;
begin
  perform learning_private.require_learner(learner);
  select * into plan from public.learning_plans where user_id=learner;
  perform public.practice_overview();
  select * into state from learning_private.practice_progress where user_id=learner for update;
  if state.placed then raise exception 'Placement is already complete'; end if;
  if exists(select 1 from learning_private.placement_attempts where user_id=learner) then
    return public.practice_overview();
  end if;
  needed := learning_private.step_for_level(plan.start_level);
  en_count := case when plan.language='both' then 5 when plan.language='en' then 10 else 0 end;
  hi_count := 10-en_count;
  if (select count(*) from learning_private.practice_bank where step_number=needed and language='en' and published)<en_count
    or (select count(*) from learning_private.practice_bank where step_number=needed and language='hi' and published)<hi_count
    then raise exception 'Placement bank is incomplete'; end if;
  with picked as (
    (select id,question,solution from learning_private.practice_bank where step_number=needed and language='en' and published
      and question->>'type' in ('mcq','fill') order by random() limit en_count)
    union all
    (select id,question,solution from learning_private.practice_bank where step_number=needed and language='hi' and published
      and question->>'type' in ('mcq','fill') order by random() limit hi_count)
  ) select jsonb_agg(question || jsonb_build_object('id',id,'solution',solution) order by id) into selected from picked;
  insert into learning_private.placement_attempts(user_id,selected_level,items) values(learner,plan.start_level,selected);
  return public.practice_overview();
end;
$$;

create or replace function public.answer_placement(question_id text, response jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid := auth.uid(); attempt learning_private.placement_attempts; item jsonb;
  correct boolean; count_answered integer; assigned_level text;
begin
  perform learning_private.require_learner(learner);
  select * into attempt from learning_private.placement_attempts where user_id=learner for update;
  if attempt.user_id is null or attempt.finished_at is not null then raise exception 'No active placement'; end if;
  if attempt.answers ? question_id then return attempt.answers->question_id; end if;
  select x into item from jsonb_array_elements(attempt.items) x where x->>'id'=question_id;
  if item is null then raise exception 'Question is not assigned'; end if;
  correct := learning_private.grade_item(item->'solution',response);
  update learning_private.placement_attempts set answers=answers || jsonb_build_object(question_id,
    jsonb_build_object('correct',correct,'explanation',item->>'explanation','revision',item->>'revision'))
    where user_id=learner returning * into attempt;
  count_answered := (select count(*) from jsonb_object_keys(attempt.answers));
  if count_answered=10 then
    select count(*) into count_answered from jsonb_each(attempt.answers) x where x.value->>'correct'='true';
    assigned_level := case when count_answered>=8 then attempt.selected_level else learning_private.lower_level(attempt.selected_level) end;
    update learning_private.placement_attempts set finished_at=now(),score=count_answered,result_level=assigned_level where user_id=learner;
    update learning_private.practice_progress set placed=true,current_step=learning_private.step_for_level(assigned_level),updated_at=now()
      where user_id=learner;
  end if;
  return (select answers->question_id from learning_private.placement_attempts where user_id=learner);
end;
$$;

create or replace function public.begin_practice()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  today date; latest learning_private.practice_attempts; selected jsonb; count_en integer; count_hi integer;
  next_number integer;
begin
  perform learning_private.require_learner(learner);
  select * into plan from public.learning_plans where user_id=learner;
  perform public.practice_overview();
  select * into state from learning_private.practice_progress where user_id=learner for update;
  if not state.placed then raise exception 'Finish placement first'; end if;
  if state.current_step>150 then return public.practice_overview(); end if;
  today := (now() at time zone state.study_timezone)::date;
  if state.last_advanced>=today then return public.practice_overview(); end if;
  select * into latest from learning_private.practice_attempts where user_id=learner and study_day=today
    order by attempt_number desc limit 1;
  if latest.id is not null and latest.finished_at is null then return public.practice_overview(); end if;
  if latest.passed then return public.practice_overview(); end if;
  if latest.id is not null then
    count_en := (select count(*) from jsonb_array_elements(latest.items) x where x->>'language'='en');
    count_hi := latest.total-count_en;
  else
    count_en := case when plan.language='both' then plan.minutes/2 when plan.language='en' then plan.minutes else 0 end;
    count_hi := plan.minutes-count_en;
  end if;
  if (select count(*) from learning_private.practice_bank where step_number=state.current_step and language='en' and published)<count_en
    or (select count(*) from learning_private.practice_bank where step_number=state.current_step and language='hi' and published)<count_hi
    then raise exception 'Practice bank is incomplete for this step'; end if;
  next_number := coalesce(latest.attempt_number,0)+1;
  with picked as (
    (select id,question from learning_private.practice_bank where step_number=state.current_step and language='en' and published
      order by (case when latest.id is null then 0 else case when latest.items @> jsonb_build_array(jsonb_build_object('id',id)) then 1 else 0 end end),random() limit count_en)
    union all
    (select id,question from learning_private.practice_bank where step_number=state.current_step and language='hi' and published
      order by (case when latest.id is null then 0 else case when latest.items @> jsonb_build_array(jsonb_build_object('id',id)) then 1 else 0 end end),random() limit count_hi)
  ), shuffled as (
    select learning_private.public_item(question) || jsonb_build_object('id',id,'options',
      case when question ? 'options' then (select jsonb_agg(value order by random()) from jsonb_array_elements(question->'options') value)
        else '[]'::jsonb end,
      'left',case when question ? 'left' then (select jsonb_agg(value order by random()) from jsonb_array_elements(question->'left') value)
        else '[]'::jsonb end,
      'right',case when question ? 'right' then (select jsonb_agg(value order by random()) from jsonb_array_elements(question->'right') value)
        else '[]'::jsonb end,
      'tiles',case when question ? 'tiles' then (select jsonb_agg(value order by random()) from jsonb_array_elements(question->'tiles') value)
        else '[]'::jsonb end) item from picked
  ) select jsonb_agg(item order by random()) into selected from shuffled;
  insert into learning_private.practice_attempts(user_id,study_day,step_number,attempt_number,items,total)
    values(learner,today,state.current_step,next_number,selected,count_en+count_hi);
  return public.practice_overview();
end;
$$;

create or replace function public.answer_practice(attempt_id uuid, question_id text, response jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid := auth.uid(); attempt learning_private.practice_attempts; item jsonb; bank learning_private.practice_bank;
  result jsonb; correct boolean;
begin
  perform learning_private.require_learner(learner);
  select * into attempt from learning_private.practice_attempts where id=attempt_id and user_id=learner for update;
  if attempt.id is null or attempt.finished_at is not null then raise exception 'No active practice attempt'; end if;
  if attempt.answers ? question_id then return attempt.answers->question_id; end if;
  select x into item from jsonb_array_elements(attempt.items) x where x->>'id'=question_id;
  if item is null then raise exception 'Question is not assigned'; end if;
  select * into bank from learning_private.practice_bank where id=question_id;
  correct := learning_private.grade_item(bank.solution,response);
  result := jsonb_build_object('correct',correct,'solution',bank.solution->'value',
    'explanation',bank.question->>'explanation','revision',bank.question->>'revision');
  update learning_private.practice_attempts set answers=answers || jsonb_build_object(question_id,result) where id=attempt_id;
  return result;
end;
$$;

create or replace function public.finish_practice(attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid := auth.uid(); attempt learning_private.practice_attempts; state learning_private.practice_progress;
  correct_count integer; did_pass boolean;
begin
  perform learning_private.require_learner(learner);
  select * into attempt from learning_private.practice_attempts where id=attempt_id and user_id=learner for update;
  if attempt.id is null then raise exception 'Attempt not found'; end if;
  if attempt.finished_at is not null then return public.practice_overview(); end if;
  if (select count(*) from jsonb_object_keys(attempt.answers))<>attempt.total then raise exception 'Answer every question first'; end if;
  select count(*) into correct_count from jsonb_each(attempt.answers) x where x.value->>'correct'='true';
  did_pass := correct_count >= ceil(attempt.total*0.8);
  update learning_private.practice_attempts set score=correct_count,passed=did_pass,finished_at=now() where id=attempt_id;
  if did_pass then
    select * into state from learning_private.practice_progress where user_id=learner for update;
    if state.current_step=attempt.step_number and (state.last_advanced is null or state.last_advanced<attempt.study_day) then
      update learning_private.practice_progress set current_step=current_step+1,last_advanced=attempt.study_day,updated_at=now() where user_id=learner;
    end if;
  end if;
  return public.practice_overview();
end;
$$;

revoke all on function public.practice_overview(), public.begin_placement(), public.answer_placement(text,jsonb),
  public.begin_practice(), public.answer_practice(uuid,text,jsonb), public.finish_practice(uuid) from public,anon;
grant execute on function public.practice_overview(), public.begin_placement(), public.answer_placement(text,jsonb),
  public.begin_practice(), public.answer_practice(uuid,text,jsonb), public.finish_practice(uuid) to authenticated;
commit;
