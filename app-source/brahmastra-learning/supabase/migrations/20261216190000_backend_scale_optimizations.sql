-- Scale learner reads while preserving level, question quality, grading and historic attempts.
begin;
create table learning_private.practice_bank_revision(singleton boolean primary key default true check(singleton),version bigint not null default 1);
insert into learning_private.practice_bank_revision(singleton) values(true);
alter table learning_private.practice_bank_revision enable row level security;
revoke all on learning_private.practice_bank_revision from public,anon,authenticated;
alter table learning_private.practice_attempts add column bank_revision bigint;
create function learning_private.bump_practice_bank_revision() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update learning_private.practice_bank_revision set version=version+1 where singleton;
 return null;
end $$;
revoke all on function learning_private.bump_practice_bank_revision() from public,anon,authenticated;
create trigger practice_bank_revision_change after insert or update or delete or truncate on learning_private.practice_bank
 for each statement execute function learning_private.bump_practice_bank_revision();
-- An out-of-band attempt edit must also pass the normal resume safety check.
create function learning_private.invalidate_attempt_bank_revision() returns trigger language plpgsql set search_path='' as $$
begin
 if new.items is distinct from old.items and new.bank_revision is not distinct from old.bank_revision then
  new.bank_revision:=null;
 end if;
 return new;
end $$;
revoke all on function learning_private.invalidate_attempt_bank_revision() from public,anon,authenticated;
create trigger practice_attempt_items_revision before update of items on learning_private.practice_attempts
 for each row execute function learning_private.invalidate_attempt_bank_revision();

-- Narrow indexes for a learner's recent history, local-day completion windows and parent FK lookups.
create index if not exists practice_attempts_user_created_idx on learning_private.practice_attempts(user_id,created_at desc);
create index if not exists practice_attempts_user_finished_idx on learning_private.practice_attempts(user_id,finished_at desc) where finished_at is not null;
create index if not exists listening_checks_lesson_idx on learning_private.listening_checks(lesson_id);
create index if not exists reminder_deliveries_endpoint_idx on learning_private.reminder_deliveries(endpoint);
create index if not exists reminder_deliveries_scheduled_idx on learning_private.reminder_deliveries(scheduled_at);
create index if not exists study_drafts_lesson_idx on learning_private.study_drafts(lesson_id);
create index if not exists study_tasks_lesson_idx on learning_private.study_tasks(lesson_id);
create index if not exists game_question_history_word_idx on public.game_question_history(word_id);
create index if not exists lesson_progress_lesson_idx on public.lesson_progress(lesson_id);
create index if not exists speaking_attempts_lesson_idx on public.speaking_attempts(lesson_id);
create index if not exists guest_quiz_edition_period_idx on learning_private.guest_quiz_editions(period);

-- Limit expensive authenticated starts, with independent per-learner counters.
create table learning_private.learning_request_limits(
 user_id uuid not null references auth.users(id) on delete cascade,
 action text not null, window_start timestamptz not null, requests integer not null,
 primary key(user_id,action));
alter table learning_private.learning_request_limits enable row level security;
revoke all on learning_private.learning_request_limits from public,anon,authenticated;
create function learning_private.admit_learning_request(learner uuid, action_key text, max_requests integer)
returns void language plpgsql set search_path='' as $$
declare this_window timestamptz:=date_trunc('minute',clock_timestamp()); used integer;
begin
 insert into learning_private.learning_request_limits(user_id,action,window_start,requests) values(learner,action_key,this_window,1)
 on conflict(user_id,action) do update set
 requests=case when learning_private.learning_request_limits.window_start=excluded.window_start then learning_private.learning_request_limits.requests+1 else 1 end,
 window_start=excluded.window_start returning requests into used;
 if used>max_requests then raise exception 'Too many practice start requests; please wait a moment' using errcode='PT429'; end if;
end $$;
revoke all on function learning_private.admit_learning_request(uuid,text,integer) from public,anon,authenticated;
-- Expensive inventory scans back off only when all candidate cells have sufficient content.
create table learning_private.practice_inventory_cooldown(singleton boolean primary key default true check(singleton),retry_after timestamptz not null default '-infinity');
insert into learning_private.practice_inventory_cooldown(singleton) values(true);
alter table learning_private.practice_inventory_cooldown enable row level security;
revoke all on learning_private.practice_inventory_cooldown from public,anon,authenticated;
CREATE OR REPLACE FUNCTION learning_private.practice_candidates(step_key integer, lang_key text)
 RETURNS TABLE(id text, question jsonb, solution jsonb, source text, curriculum_day integer, skill text)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
  return query with positioned as (
    select b.*,
      case when b.source='fundamentals' then 0
        when b.id ~ '^starter-[0-9]+-(en|hi)-[bfiam]-[0-9]+-[0-9]+$'
          then substring(b.id from '^starter-[0-9]+-(?:en|hi)-[bfiam]-([0-9]+)-')::integer
        when b.source='curated-lexicon' then 15
        when b.question->>'policy_version' in ('2','3') and b.question->>'curriculum_day' ~ '^[0-9]{1,2}$'
          then (b.question->>'curriculum_day')::integer end as day_number
    from learning_private.practice_bank b
    where b.published and b.language=lang_key and
      (b.step_number between greatest(learning_private.step_for_level(learning_private.level_for_step(step_key)),step_key-3) and step_key
        or (step_key between 1 and 10 and b.source='fundamentals'))
  ), eligible as materialized (
    select p.*, md5(lower(p.question->>'prompt')) as fingerprint, coalesce(nullif(p.question->>'skill',''),p.language || ':' ||
      learning_private.level_for_step(step_key) || ':' || p.day_number) as skill_key
    from positioned p
    where not (step_key=1 and lang_key='hi' and p.source<>'fundamentals' and p.question->>'policy_version' is distinct from '3')
      and not learning_private.practice_translation_requires_hindi_typing(p.question, p.solution)
      and p.day_number between 0 and learning_private.practice_day_limit(step_key)
      and (step_key>10 or (p.source<>'curated-lexicon'
        and (p.source<>'gemini' or p.question->>'reviewed'='true')
        and (step_key>2 or p.question->>'type'='mcq')))
  ), quality as (
    select count(distinct e0.fingerprint) filter(where e0.question->>'policy_version'='3') as total,
      count(distinct e0.fingerprint) filter(where e0.question->>'policy_version'='3' and e0.question->>'type'='mcq') as mcqs
    from eligible e0
  )
  select distinct on (e.fingerprint) e.id,
    e.question || jsonb_build_object('skill',e.skill_key,'curriculum_day',e.day_number),
    e.solution,e.source,e.day_number,e.skill_key
  from eligible e cross join quality q
  where q.total<60 or q.mcqs<30
    or (coalesce(e.question->>'format','')<>'paired' and e.source<>'fundamentals')
  order by e.fingerprint,e.id;
end;
$function$;

CREATE OR REPLACE FUNCTION learning_private.daily_practice_pick(learner uuid, step_key integer, lang_key text, needed integer, previous jsonb DEFAULT '[]'::jsonb)
 RETURNS TABLE(id text, question jsonb, solution jsonb, curriculum_day integer)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if needed<=0 then return; end if;
 perform learning_private.ensure_daily_four(step_key,lang_key);
 return query
 with candidates as materialized (
 select c.* from learning_private.practice_candidates(step_key,lang_key) c
 where c.question->>'type'<>'mcq' or (
 jsonb_typeof(c.question->'options')='array' and jsonb_array_length(c.question->'options')=4
 and (select count(distinct value) from jsonb_array_elements_text(c.question->'options') value)=4
 and c.question->'options' ? (c.solution->>'value'))
 ), observations as materialized (
 select item->>'id' item_id,md5(lower(item->>'prompt')) fingerprint,item->>'skill' skill,a.created_at,
 a.answers->(item->>'id')->>'correct' correct
 from learning_private.practice_attempts a cross join lateral jsonb_array_elements(a.items) item
 where a.user_id=learner and a.created_at>=now()-interval '14 days'
 ), seen_counts as materialized (
 select o.fingerprint,count(*) seen from observations o group by o.fingerprint
 ), skill_state as (
 select distinct on(o.skill) o.skill,avg((o.correct='true')::int)<0.8 weak
 from observations o where o.correct is not null group by o.skill,o.created_at order by o.skill,o.created_at desc
 ), scored as materialized (
 select c.*,coalesce(s.weak,false) weak,
 coalesce(h.seen,0) seen,
 exists(select 1 from jsonb_array_elements(coalesce(previous,'[]')) x where x->>'id'=c.id or lower(x->>'prompt')=lower(c.question->>'prompt')) repeated,
 random() tie
 from candidates c left join skill_state s on s.skill=c.skill
 left join seen_counts h on h.fingerprint=md5(lower(c.question->>'prompt'))
 ), review as materialized (
 select * from scored s where s.weak order by s.repeated,s.seen,abs(s.curriculum_day-learning_private.practice_day_limit(step_key)),s.tie limit greatest(0,needed/4)
 ), ranked as (
 select s.*,row_number() over(partition by s.question->>'type' order by s.repeated,s.seen,
 abs(s.curriculum_day-learning_private.practice_day_limit(step_key)),s.tie) format_rank
 from scored s where s.id not in(select r.id from review r)
 ), fresh as (
 select * from ranked r order by r.repeated,
 (r.format_rank-1)::numeric / case when r.question->>'type'='mcq' then 3 else 1 end,
 r.seen,r.tie limit greatest(0,needed-(select count(*) from review))
 )
 select r.id,r.question,r.solution,r.curriculum_day from review r
 union all select f.id,f.question,f.solution,f.curriculum_day from fresh f;
end $function$;

CREATE OR REPLACE FUNCTION learning_private.select_practice_items(learner uuid, step_key integer, lang_key text, needed integer, mcq_only boolean DEFAULT false)
 RETURNS TABLE(id text, question jsonb, solution jsonb, curriculum_day integer)
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  with candidates as materialized (
    select * from learning_private.practice_candidates(step_key,lang_key)
    where needed>0 and (not mcq_only or question->>'type'='mcq')
  ), observations as materialized (
    select item->>'id' as item_id,md5(lower(item->>'prompt')) as fingerprint,
      coalesce(item->>'skill',b.language || ':' || learning_private.level_for_step(a.step_number) || ':' ||
        substring(b.id from '^starter-[0-9]+-(?:en|hi)-[bfiam]-([0-9]+)-')) as skill,
      a.created_at, a.answers->(item->>'id')->>'correct' as correct
    from learning_private.practice_attempts a
    cross join lateral jsonb_array_elements(a.items) item
    left join learning_private.practice_bank b on b.id=item->>'id'
    where a.user_id=learner and a.created_at>=now()-interval '14 days'
  ), seen_counts as materialized (
    select o.fingerprint,count(*) seen from observations o group by o.fingerprint
  ), skill_state as (
    select distinct on (skill) skill,
      case when avg((correct='true')::integer)>=0.8 then 'true' else 'false' end as correct
    from observations where correct is not null
    group by skill,created_at order by skill,created_at desc
  ), scored as materialized (
    select c.*,coalesce(s.correct='false',false) as weak,
      coalesce(h.seen,0) as seen,
      random() as tie
    from candidates c left join skill_state s using(skill)
    left join seen_counts h on h.fingerprint=md5(lower(c.question->>'prompt'))
  ), review as materialized (
    select * from scored where weak
    order by case when question->>'policy_version'='3' then 0 when coalesce(question->>'format','')='paired' then 2 when source='fundamentals' then 3 else 1 end,seen,abs(curriculum_day-learning_private.practice_day_limit(step_key)),tie
    limit greatest(0,needed/5)
  ), fresh as (
    select * from scored where id not in (select id from review)
    order by weak,case when question->>'policy_version'='3' then 0 when coalesce(question->>'format','')='paired' then 2 when source='fundamentals' then 3 else 1 end,seen,abs(curriculum_day-learning_private.practice_day_limit(step_key)),tie
    limit greatest(0,needed-(select count(*) from review))
  )
  select id,question,solution,curriculum_day from review
  union all select id,question,solution,curriculum_day from fresh;
$function$;

CREATE OR REPLACE FUNCTION public.practice_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  today date; latest learning_private.practice_attempts; placement learning_private.placement_attempts; refreshed jsonb; start_step integer; bank_rev bigint;
begin
  perform learning_private.require_learner(learner);
  select * into plan from public.learning_plans where user_id=learner;
  select * into state from learning_private.practice_progress where user_id=learner;
  if state.user_id is null then
  insert into learning_private.practice_progress(user_id,placed,current_step,study_timezone)
    values (learner,plan.start_level='Beginner',learning_private.step_for_level(plan.start_level),
      coalesce((select timezone from public.profiles where user_id=learner),'Asia/Kolkata'))
    on conflict (user_id) do nothing;
  select * into state from learning_private.practice_progress where user_id=learner;
  end if;
  today := (now() at time zone state.study_timezone)::date;
  select * into placement from learning_private.placement_attempts where user_id=learner;
  select * into latest from learning_private.practice_attempts where user_id=learner and
      ((finished_at is null and step_number=state.current_step)
        or (finished_at >= (today::timestamp at time zone state.study_timezone)
          and finished_at < ((today+1)::timestamp at time zone state.study_timezone)))
    order by (finished_at is null) desc,coalesce(finished_at,created_at) desc,study_day desc,attempt_number desc,id desc limit 1 for update;
  if latest.id is not null and latest.finished_at is null and not latest.mastery then
    select version into bank_rev from learning_private.practice_bank_revision where singleton;
    if latest.bank_revision is distinct from bank_rev then
      refreshed := learning_private.refresh_practice_items(learner,latest.step_number,latest.items,latest.answers);
      update learning_private.practice_attempts set items=refreshed,bank_revision=bank_rev where id=latest.id returning * into latest;
    end if;
  end if;
  start_step := learning_private.step_for_level(coalesce(placement.result_level,'Beginner'));
  return jsonb_build_object('placed',state.placed,'step',state.current_step,
    'level',learning_private.level_for_step(state.current_step),'today',today,
    'last_advanced',state.last_advanced,
    'pace',learning_private.practice_pace(learner,plan.minutes,state,today),
    'learning_day',least(151-start_step,greatest(1,state.current_step-start_step+1)),
    'completed_days',greatest(0,state.current_step-start_step),
    'placement',case when placement.user_id is null then null else jsonb_build_object(
      'items',learning_private.public_practice_items(placement.items,placement.user_id::text),
      'answers',placement.answers,'score',placement.score,'result_level',placement.result_level) end,
    'attempt',case when latest.id is null then null else jsonb_build_object(
      'id',latest.id,'step',latest.step_number,'started_on',latest.study_day,'mastery',latest.mastery,
      'items',learning_private.public_practice_items(latest.items,latest.id::text),'answers',latest.answers,
      'score',latest.score,'passed',latest.passed,'finished',latest.finished_at is not null) end);
end;
$function$;

CREATE OR REPLACE FUNCTION public.begin_practice()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  today date; latest learning_private.practice_attempts; selected jsonb; count_en integer; count_hi integer;
  next_number integer; pace jsonb; is_mastery boolean; bank_rev bigint;
begin
  perform learning_private.require_learner(learner);
  perform learning_private.admit_learning_request(learner,'begin_practice',60);
  perform pg_advisory_xact_lock(hashtextextended('practice:' || learner::text,0));
  select * into plan from public.learning_plans where user_id=learner;
  perform public.practice_overview();
  select * into state from learning_private.practice_progress where user_id=learner for update;
  if not state.placed then raise exception 'Finish placement first'; end if;
  if state.current_step>150 then return public.practice_overview(); end if;
  today := (now() at time zone state.study_timezone)::date;
  pace:=learning_private.practice_pace(learner,plan.minutes,state,today);
  if (pace->>'remaining_steps')::integer<=0 then return public.practice_overview(); end if;
  select * into latest from learning_private.practice_attempts where user_id=learner and step_number=state.current_step
    and (finished_at is null or (finished_at >= (today::timestamp at time zone state.study_timezone)
      and finished_at < ((today+1)::timestamp at time zone state.study_timezone)))
    order by (finished_at is null) desc,coalesce(finished_at,created_at) desc,study_day desc,attempt_number desc,id desc limit 1 for update;
  if latest.id is not null and latest.finished_at is null then return public.practice_overview(); end if;
  if latest.passed then return public.practice_overview(); end if;
  if state.pace_day is distinct from today then
    update learning_private.practice_progress set pace_day=today,pace_minutes=(pace->>'minutes')::integer,
      pace_limit=(pace->>'daily_steps')::integer,pace_carry=(pace->>'carry_minutes')::integer where user_id=learner;
  end if;
  is_mastery:=state.current_step in (10,30,60,100,150);
  count_en := case when plan.language='both' then 5 when plan.language='en' then 10 else 0 end;
  count_hi := 10-count_en;
  select coalesce(max(attempt_number),0)+1 into next_number
    from learning_private.practice_attempts where user_id=learner and study_day=today;
  select version into bank_rev from learning_private.practice_bank_revision where singleton;
  with picked as (
    select * from learning_private.daily_practice_pick(learner,state.current_step,'en',case when is_mastery then 0 else count_en end,coalesce(latest.items,'[]'))
    union all
    select * from learning_private.daily_practice_pick(learner,state.current_step,'hi',case when is_mastery then 0 else count_hi end,coalesce(latest.items,'[]'))
    union all
    select * from learning_private.mastery_practice_pick(state.current_step,'en',case when is_mastery then count_en else 0 end,coalesce(latest.items,'[]'))
    union all
    select * from learning_private.mastery_practice_pick(state.current_step,'hi',case when is_mastery then count_hi else 0 end,coalesce(latest.items,'[]'))
  ), shuffled as (
    select p.question->>'language' lang,
      learning_private.daily_shuffle(p.question,p.solution,prev.item)||jsonb_build_object('id',p.id) item,
      row_number() over(partition by p.question->>'language' order by random()) rn
    from picked p left join lateral (
      select x.value item from jsonb_array_elements(coalesce(latest.items,'[]')) x(value)
       where x.value->>'id'=p.id or lower(x.value->>'prompt')=lower(p.question->>'prompt') limit 1
    ) prev on true
  ) select jsonb_agg(item order by rn,case when count_hi>count_en or (count_hi=count_en and next_number%2=0)
    then case lang when 'hi' then 0 else 1 end else case lang when 'en' then 0 else 1 end end)
    into selected from shuffled;
  if jsonb_array_length(coalesce(selected,'[]'::jsonb))<>count_en+count_hi then
    raise exception 'Level-safe practice bank is incomplete for this step'; end if;
  insert into learning_private.practice_attempts(user_id,study_day,step_number,attempt_number,items,total,mastery,bank_revision)
    values(learner,today,state.current_step,next_number,selected,count_en+count_hi,is_mastery,bank_rev);
  return public.practice_overview();
end;
$function$;

CREATE OR REPLACE FUNCTION public.begin_placement()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  selected jsonb; needed integer; en_count integer; hi_count integer;
begin
  perform learning_private.require_learner(learner);
  perform learning_private.admit_learning_request(learner,'begin_placement',30);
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
  with picked as (
    select * from learning_private.select_practice_items(learner,needed,'en',en_count,true)
    union all
    select * from learning_private.select_practice_items(learner,needed,'hi',hi_count,true)
  ) select jsonb_agg(question || jsonb_build_object('id',id,'solution',solution,'options',
      (select jsonb_agg(value order by random()) from jsonb_array_elements(question->'options') value))
    order by curriculum_day,random()) into selected from picked;
  if jsonb_array_length(coalesce(selected,'[]'::jsonb))<>10 then
    raise exception 'Level-safe placement bank is incomplete'; end if;
  insert into learning_private.placement_attempts(user_id,selected_level,items) values(learner,plan.start_level,selected);
  return public.practice_overview();
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_presence_heartbeat()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare learner uuid:=auth.uid(); moment timestamptz:=clock_timestamp();
begin
 perform learning_private.require_learner(learner);
 insert into learning_private.app_online_presence(user_id,last_seen) values(learner,moment)
 on conflict(user_id) do update set last_seen=excluded.last_seen
 where learning_private.app_online_presence.last_seen<excluded.last_seen-interval '90 seconds';
end $function$;

CREATE OR REPLACE FUNCTION public.admin_online_learners()
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform learning_private.require_editor();
 return (select count(*)::integer from learning_private.app_online_presence a join public.learning_plans p on p.user_id=a.user_id
 where a.last_seen>=now()-interval '5 minutes' and not exists(select 1 from learning_private.content_admins c where c.user_id=a.user_id));
end $function$;

CREATE OR REPLACE FUNCTION public.claim_smart_practice()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d date:=learning_private.common_today(); settings learning_private.smart_practice_settings%rowtype;
 remaining integer; chosen record; job learning_private.smart_practice_jobs%rowtype;
begin
 if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
 select * into settings from learning_private.smart_practice_settings where id for update;
 if not settings.enabled then return null; end if;
 update learning_private.smart_practice_jobs set status='failed',finished_at=now(),error_code='expired_claim'
 where status='working' and started_at<now()-interval '5 minutes';
 update learning_private.smart_practice_jobs set status=case when review_attempts>=3 then 'failed' else 'pending_review' end, review_after=now()+interval '1 minute',error_code='expired_review'
 where status='reviewing' and review_after<now()-interval '5 minutes';
 update learning_private.smart_practice_jobs set status='failed',drafts=null,finished_at=now(),error_code='review_expired' where status='pending_review' and day<d-1;
 -- One worker at a time; no parallel generation/review stampede.
 if exists(select 1 from learning_private.smart_practice_jobs where status in ('working','reviewing')) then return null; end if;
 select * into job from learning_private.smart_practice_jobs where status='pending_review' and review_after<=now() and review_attempts<3 order by review_after limit 1 for update;
 if found then
  update learning_private.smart_practice_jobs set status='reviewing',review_attempts=review_attempts+1,review_after=now() where id=job.id returning * into job;
  return jsonb_build_object('phase','review','id',job.id,'day',job.day,'step',job.step,'language',job.language,'needed',job.requested,'minimumMcq',job.minimum_mcq,'dayLimit',learning_private.practice_day_limit(job.step),'level',learning_private.level_for_step(job.step),'drafts',job.drafts,'examples',(select coalesce(jsonb_agg(q.prompt),'[]'::jsonb) from (select question->>'prompt' prompt from learning_private.practice_candidates(job.step,job.language) limit 32) q));
 end if;
 if exists(select 1 from learning_private.smart_practice_jobs where status='pending_review') then return null; end if;
 select settings.daily_budget-coalesce(sum(requested),0) into remaining
 from learning_private.smart_practice_jobs where day=d;
 if remaining<=0 then return null; end if;
 if exists(select 1 from learning_private.practice_inventory_cooldown where singleton and retry_after>clock_timestamp()) then return null; end if;
 with active as (
   select p.current_step,lp.language,count(*)::int learners
   from learning_private.practice_progress p join public.learning_plans lp on lp.user_id=p.user_id
   where p.placed and p.current_step<=150 and (p.updated_at>=now()-interval '14 days'
     or exists(select 1 from learning_private.practice_attempts a where a.user_id=p.user_id and a.created_at>=now()-interval '14 days'))
   group by p.current_step,lp.language
 ), cells as (
   select c.step,c.lang,sum(c.learners)::int learners from (
     select s.step,l.lang,a.learners
     from active a cross join lateral (values(a.current_step),(least(150,a.current_step+1))) s(step)
     cross join (values('en'),('hi')) l(lang)
     where a.language=l.lang or a.language='both'
     union all
     -- Review every level and language in a rotating ten-day window, even
     -- before a learner reaches it. Active demand still wins the queue.
     select s.step,l.lang,0 learners
     from generate_series(1,150) s(step) cross join (values('en'),('hi')) l(lang)
     where (s.step-1)%10=extract(doy from d)::int%10
   ) c group by c.step,c.lang
 ), inventory as (
   select c.*, counts.total,counts.mcq
   from cells c cross join lateral (
     select count(distinct learning_private.question_fingerprint(question->>'prompt')) filter (where question->>'policy_version'='3')::int total,
       count(distinct learning_private.question_fingerprint(question->>'prompt')) filter(where question->>'policy_version'='3' and question->>'type'='mcq')::int mcq
     from learning_private.practice_candidates(c.step,c.lang)
   ) counts
   where not exists(select 1 from learning_private.smart_practice_jobs j
     where j.day=d and j.step=c.step and j.language=c.lang and j.started_at>now()-interval '30 minutes')
   and (select count(*) from learning_private.smart_practice_jobs j where j.day=d and j.step=c.step and j.language=c.lang)<3
 )
 select * into chosen from inventory where total<settings.target or mcq<30
 order by (total<60) desc,(mcq<30) desc,learners desc,total,step,lang limit 1;
 if not found then
   update learning_private.practice_inventory_cooldown set retry_after=clock_timestamp()+interval '5 minutes' where singleton;
   return null;
 end if;
 insert into learning_private.smart_practice_jobs(day,step,language,requested,minimum_mcq)
 values(d,chosen.step,chosen.lang,least(10,remaining,greatest(settings.target-chosen.total,30-chosen.mcq)),
  least(10,remaining,greatest(0,30-chosen.mcq))) returning * into job;
 return jsonb_build_object('phase','generate','id',job.id,'day',d,'step',job.step,'language',job.language,'needed',job.requested,
 'minimumMcq',job.minimum_mcq,'dayLimit',learning_private.practice_day_limit(job.step),'level',learning_private.level_for_step(job.step),
 'examples',(select coalesce(jsonb_agg(q.prompt),'[]'::jsonb) from (
   select question->>'prompt' prompt from learning_private.practice_candidates(job.step,job.language) limit 32) q));
end $function$;

CREATE OR REPLACE FUNCTION public.claim_push_deliveries()
 RETURNS TABLE(delivery_id bigint, attempt integer, endpoint text, p256dh text, auth_key text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare schedule public.reminders; fence timestamptz := now() - interval '5 minutes';
begin
  for schedule in select r.* from public.reminders r where r.enabled and r.next_at<=now() order by r.next_at limit 100 for update skip locked loop
    if schedule.next_at>=fence then
      insert into learning_private.reminder_deliveries(user_id,endpoint,scheduled_at)
        select s.user_id,s.endpoint,schedule.next_at from public.push_subscriptions s where s.user_id=schedule.user_id
        on conflict on constraint reminder_deliveries_user_id_endpoint_scheduled_at_key do nothing;
    end if;
    update public.reminders r set next_at=learning_private.next_reminder(now(),schedule.local_time,schedule.weekdays,schedule.timezone) where r.user_id=schedule.user_id;
  end loop;
  return query with ready as (select d.id from learning_private.reminder_deliveries d where d.status in ('pending','processing') and d.available_at<=now() and d.scheduled_at>=fence and d.attempts<3
    order by d.available_at,d.id limit 25 for update skip locked),
    locked as (update learning_private.reminder_deliveries d set status='processing',attempts=d.attempts+1,available_at=now()+interval '90 seconds' from ready where d.id=ready.id returning d.*)
  select l.id,l.attempts,s.endpoint,s.p256dh,s.auth from locked l join public.push_subscriptions s on s.endpoint=l.endpoint and s.user_id=l.user_id;
  delete from learning_private.reminder_deliveries d where d.id in
    (select old.id from learning_private.reminder_deliveries old where old.scheduled_at<now()-interval '14 days'
     order by old.scheduled_at limit 500 for update skip locked);
end $function$;

CREATE OR REPLACE FUNCTION public.guest_quiz_edition(quiz_mode text, quiz_period date, chosen_track text, chosen_level text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare edition learning_private.guest_quiz_editions; today date:=(now() at time zone 'UTC')::date; items jsonb;
begin
  if quiz_mode is null or quiz_mode not in ('daily','weekly') or chosen_track is null or chosen_track not in ('en','hi')
    or chosen_level is null or chosen_level not in ('Beginner','Foundation','Intermediate','Advanced','Master')
    or quiz_period is null or quiz_period not between (case when quiz_mode='weekly' then today-7 else today-1 end) and today+1
    or (quiz_mode='weekly' and extract(isodow from quiz_period)<>1) then raise exception 'Invalid quiz edition'; end if;
  select * into edition from learning_private.guest_quiz_editions
    where mode=quiz_mode and period=quiz_period and track=chosen_track and level=chosen_level;
  if not found then
    -- Share the first creation of an edition across concurrent guest requests.
    perform pg_advisory_xact_lock(hashtextextended('guest-quiz:'||quiz_mode||':'||quiz_period::text||':'||chosen_track||':'||chosen_level,42017));
    select * into edition from learning_private.guest_quiz_editions
      where mode=quiz_mode and period=quiz_period and track=chosen_track and level=chosen_level;
    if found then
      return jsonb_build_object('edition',edition.id,'day',edition.period,'questions',learning_private.public_questions(edition.questions));
    end if;
    items:=learning_private.quiz_snapshot(quiz_mode,quiz_period,chosen_track,chosen_level,null);
    if coalesce(jsonb_array_length(items),0)<>(case when quiz_mode='weekly' then 8 else 5 end) then
      raise exception 'Quiz content is not ready';
    end if;
    delete from learning_private.guest_quiz_editions where period<today-45;
    insert into learning_private.guest_quiz_editions(mode,period,track,level,questions)
      values(quiz_mode,quiz_period,chosen_track,chosen_level,items) on conflict do nothing;
    select * into edition from learning_private.guest_quiz_editions
      where mode=quiz_mode and period=quiz_period and track=chosen_track and level=chosen_level;
  end if;
  return jsonb_build_object('edition',edition.id,'day',edition.period,'questions',learning_private.public_questions(edition.questions));
end;
$function$;
-- An aggregate operational sample, without query texts or learner data.
create table learning_private.backend_health_sample(
 singleton boolean primary key default true check(singleton), sampled_at timestamptz not null,
 connection_count integer not null, connection_limit integer not null, active_queries integer not null,
 slow_queries integer not null, practice_mean_ms numeric, practice_calls bigint,
 warnings text[] not null);
alter table learning_private.backend_health_sample enable row level security;
revoke all on learning_private.backend_health_sample from public,anon,authenticated;
create function learning_private.sample_backend_health() returns void language plpgsql security definer set search_path='' as $$
declare connections integer; capacity integer; active_count integer; slow_count integer;
 mean_ms numeric; call_count bigint; notices text[]:=array[]::text[];
begin
 capacity:=current_setting('max_connections')::integer;
 select count(*)::int,count(*) filter(where state='active')::int,
 count(*) filter(where state='active' and pid<>pg_backend_pid() and query_start<clock_timestamp()-interval '2 seconds')::int
 into connections,active_count,slow_count from pg_stat_activity where backend_type='client backend';
 if to_regclass('extensions.pg_stat_statements') is not null then
  execute $q$select round((sum(total_exec_time)/nullif(sum(calls),0))::numeric,1),sum(calls)::bigint
    from extensions.pg_stat_statements where query like 'WITH pgrst_source AS%' and
      (query like '%"public"."begin_practice"(%' or query like '%"public"."practice_overview"(%'
       or query like '%"public"."answer_practice"(%')$q$ into mean_ms,call_count;
 end if;
 if connections>=capacity*.75 then notices:=array_append(notices,'Database connections above 75%'); end if;
 if slow_count>=3 then notices:=array_append(notices,'Multiple database queries running longer than 2 seconds'); end if;
 if call_count>=20 and mean_ms>500 then notices:=array_append(notices,'Observed mean practice SQL time above 500 ms'); end if;
 insert into learning_private.backend_health_sample values(true,clock_timestamp(),connections,capacity,active_count,slow_count,mean_ms,call_count,notices)
 on conflict(singleton) do update set sampled_at=excluded.sampled_at,connection_count=excluded.connection_count,
 connection_limit=excluded.connection_limit,active_queries=excluded.active_queries,slow_queries=excluded.slow_queries,
 practice_mean_ms=excluded.practice_mean_ms,practice_calls=excluded.practice_calls,warnings=excluded.warnings;
 if cardinality(notices)>0 then raise warning 'Brahmastra backend health: %',array_to_string(notices,'; '); end if;
end $$;
revoke all on function learning_private.sample_backend_health() from public,anon,authenticated;
create function public.admin_backend_health() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform learning_private.require_editor();
 return (select to_jsonb(s)-'singleton' from learning_private.backend_health_sample s where singleton);
end $$;
revoke all on function public.admin_backend_health() from public,anon;
grant execute on function public.admin_backend_health() to authenticated;
select cron.schedule('brahmastra-backend-health','*/5 * * * *','select learning_private.sample_backend_health()');
commit;
