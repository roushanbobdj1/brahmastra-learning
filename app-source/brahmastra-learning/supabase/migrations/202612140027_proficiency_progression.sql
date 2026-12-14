begin;

-- Answer keys stay private; the tutor service can only publish validated batches.
create table learning_private.level_practice (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  track text not null check(track in ('en','hi')),
  level text not null check(level in ('Beginner','Foundation','Intermediate','Advanced','Master')),
  skill text not null check(skill in ('reading','grammar','vocabulary')),
  created_at timestamptz not null default now(),
  questions jsonb,
  result jsonb
);
create index level_practice_learner on learning_private.level_practice(user_id,created_at desc);
alter table learning_private.level_practice enable row level security;

create function learning_private.proficiency(learner uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
begin
  perform learning_private.require_learner(learner);
  return (
    with bands as (
      select tracks.track,levels.level,levels.rank from unnest(array['en','hi']) tracks(track)
      cross join unnest(array['Beginner','Foundation','Intermediate','Advanced','Master']) with ordinality levels(level,rank)
      where exists(select 1 from public.learning_plans p where p.user_id=learner and p.language in (tracks.track,'both'))
    ), writing as (
      select l.data->>'track' track,l.data->>'level' level,max(a.score) score
      from public.lesson_attempts a join public.lessons l on l.id=a.lesson_id
      where a.user_id=learner and a.status='passed' group by 1,2
    ), speaking as (
      select l.data->>'track' track,l.data->>'level' level,
        max(least((a.feedback->>'pronunciation')::int,(a.feedback->>'fluency')::int,(a.feedback->>'content')::int)) score
      from public.speaking_attempts a join public.lessons l on l.id=a.lesson_id
      where a.user_id=learner and a.feedback->>'understandable'='true' group by 1,2
    ), listening as (
      select l.data->>'track' track,l.data->>'level' level,count(*) filter(where c.correct) passed
      from learning_private.listening_checks c join public.lessons l on l.id=c.lesson_id
      where c.user_id=learner group by 1,2
    ), knowledge as (
      select l.data->>'track' track,l.data->>'level' level,q->>'skill' skill,count(*) total,
        round(100.0*count(*) filter(where w.result->'answers'->(q->>'id')->'selected'=w.result->'answers'->(q->>'id')->'correct')/count(*)) score
      from learning_private.weekly_quizzes w cross join lateral jsonb_array_elements(w.questions) q
      join public.lessons l on l.id=q->>'lessonId'
      where w.user_id=learner and w.result is not null and q->>'skill' in ('reading','grammar','vocabulary')
      group by 1,2,3
    ), practice as (
      select track,level,skill,max((result->>'percent')::int) score
      from learning_private.level_practice where user_id=learner and result is not null group by 1,2,3
    ), evidence as (
      select b.*,w.score writing,s.score speaking,coalesce(c.passed,0) listening,
        greatest((select score from knowledge k where (k.track,k.level,k.skill)=(b.track,b.level,'reading') and k.total>=5), (select score from practice p where (p.track,p.level,p.skill)=(b.track,b.level,'reading'))) reading,
        greatest((select score from knowledge k where (k.track,k.level,k.skill)=(b.track,b.level,'grammar') and k.total>=5), (select score from practice p where (p.track,p.level,p.skill)=(b.track,b.level,'grammar'))) grammar,
        greatest((select score from knowledge k where (k.track,k.level,k.skill)=(b.track,b.level,'vocabulary') and k.total>=5), (select score from practice p where (p.track,p.level,p.skill)=(b.track,b.level,'vocabulary'))) vocabulary
      from bands b left join writing w using(track,level) left join speaking s using(track,level) left join listening c using(track,level)
    )
    select coalesce(jsonb_agg(to_jsonb(e) || jsonb_build_object('met',
      coalesce(writing>=80 and speaking>=80 and listening>=2 and reading>=80 and grammar>=80 and vocabulary>=80,false))
      order by track,rank),'[]') from evidence e
  );
end;
$$;

create or replace function public.study_proficiency()
returns jsonb language sql stable security definer set search_path=''
as $$ select learning_private.proficiency(auth.uid()) $$;

-- The first unproved band is the only band allowed for new lessons. Each language
-- progresses independently, starting at the learner's chosen entry level.
create function learning_private.unlocked_level(learner uuid, language_key text)
returns text language sql stable set search_path=''
as $$
  select coalesce((select e->>'level' from jsonb_array_elements(learning_private.proficiency(learner)) e
    where e->>'track'=language_key and (e->>'rank')::int between
      array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'],p.start_level)
      and array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'],p.target_level)
      and not (e->>'met')::boolean order by (e->>'rank')::int limit 1),p.target_level)
  from public.learning_plans p where p.user_id=learner and p.language in (language_key,'both');
$$;

create function learning_private.level_access(learner uuid, lesson_key text)
returns boolean language sql stable set search_path=''
as $$
  select exists(select 1 from public.lessons l join public.learning_plans p on p.user_id=learner
    where l.id=lesson_key and l.published and p.language in (l.data->>'track','both')
      and array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'],l.data->>'level') between
        array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'],p.start_level)
        and array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'],learning_private.unlocked_level(learner,l.data->>'track')));
$$;

create or replace function learning_private.allowed_lesson(learner uuid, lesson_key text)
returns boolean language sql stable set search_path=''
as $$
  select learning_private.level_access(learner,lesson_key) and (
    exists(select 1 from public.lesson_progress where user_id=learner and lesson_id=lesson_key)
    or lesson_key=(select t.lesson_id from learning_private.study_tasks t
      join learning_private.study_days d on (d.user_id,d.number)=(t.user_id,t.day_number)
      where d.user_id=learner and d.completed_on is null and learning_private.level_access(learner,t.lesson_id)
        and not exists(select 1 from public.lesson_progress p where p.user_id=learner and p.lesson_id=t.lesson_id)
      order by t.position limit 1));
$$;

-- A settings update must not bypass a proficiency gate already in use.
create function learning_private.guard_start_level()
returns trigger language plpgsql security definer set search_path=''
as $$
declare band text; track text; names text[]:=array['Beginner','Foundation','Intermediate','Advanced','Master'];
begin
  if array_position(names,new.start_level)>array_position(names,old.start_level) then
    foreach track in array case when old.language='both' then array['en','hi'] else array[old.language] end loop
      foreach band in array names[array_position(names,old.start_level):array_position(names,new.start_level)-1] loop
        if not exists(select 1 from jsonb_array_elements(learning_private.proficiency(old.user_id)) e
          where e->>'track'=track and e->>'level'=band and (e->>'met')::boolean) then
          raise exception 'Pass current-level proficiency before raising the starting level';
        end if;
      end loop;
    end loop;
  end if;
  return new;
end;
$$;
create trigger guard_start_level before update of start_level on public.learning_plans
for each row execute function learning_private.guard_start_level();

-- Within the unlocked level, weak skills outrank already demonstrated skills.
create or replace function learning_private.skill_rank(learner uuid, skill text)
returns integer language sql stable set search_path=''
as $$
  select case when exists(
    select 1 from jsonb_array_elements(learning_private.proficiency(learner)) e
    where e->>'level'=learning_private.unlocked_level(learner,e->>'track') and
      case lower(skill) when 'listening' then (e->>'listening')::int<2
        else coalesce((e->>lower(skill))::int,0)<80 end
  ) then 0 else 100 end + coalesce((
    select prioritised.position::int from learning_private.course_guidance g
      join public.learning_plans p using(user_id)
      cross join lateral jsonb_array_elements_text(g.roadmap->'skills') with ordinality prioritised(name,position)
    where g.user_id=learner and g.preference_version=p.updated_at and prioritised.name=skill
  ),7);
$$;

create or replace function learning_private.assign_study_day(learner uuid)
returns void language plpgsql set search_path=''
as $$
declare
  plan public.learning_plans; today date:=learning_private.learner_day(learner);
  day_number int; tracks text[]; track text; chosen record;
  selected text[]:='{}'; spent int:=0; band text;
begin
  perform learning_private.require_learner(learner);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(learner::text,89116));
  select * into plan from public.learning_plans where user_id=learner;
  -- Repair pending assignments made by the previous time-based scheduler.
  -- Completed work and historical study days are preserved.
  delete from learning_private.study_tasks t using learning_private.study_days d
    where (d.user_id,d.number)=(t.user_id,t.day_number) and d.user_id=learner and d.completed_on is null
      and not learning_private.level_access(learner,t.lesson_id)
      and not exists(select 1 from public.lesson_progress p where p.user_id=learner and p.lesson_id=t.lesson_id);
  delete from learning_private.study_days d where d.user_id=learner and d.completed_on is null
    and not exists(select 1 from learning_private.study_tasks t where (t.user_id,t.day_number)=(d.user_id,d.number));
  update learning_private.study_days d set completed_on=today where d.user_id=learner and d.completed_on is null
    and not exists(select 1 from learning_private.study_tasks t where (t.user_id,t.day_number)=(d.user_id,d.number)
      and not exists(select 1 from public.lesson_progress p where p.user_id=learner and p.lesson_id=t.lesson_id));
  if exists(select 1 from learning_private.study_days where user_id=learner and (completed_on is null or completed_on>=today)) then return; end if;
  select coalesce(max(number),0)+1 into day_number from learning_private.study_days where user_id=learner;
  tracks:=case when plan.language='both' then array['en','hi'] else array[plan.language] end;
  foreach track in array tracks loop
    band:=learning_private.unlocked_level(learner,track);
    if exists(select 1 from jsonb_array_elements(learning_private.proficiency(learner)) e
      where e->>'track'=track and e->>'level'=plan.target_level and (e->>'met')::boolean)
      and band=plan.target_level then continue; end if;
    select l.id,greatest(1,(l.data->>'minutes')::int) minutes into chosen from public.lessons l
      where l.published and l.data->>'track'=track and l.data->>'level'=band
        and not exists(select 1 from public.lesson_progress p where p.user_id=learner and p.lesson_id=l.id)
      order by case when (l.data->>'minutes')::int<=plan.minutes/cardinality(tracks) then 0 else 1 end,
        learning_private.skill_rank(learner,l.data->>'skill'),l.position,l.id limit 1;
    -- A track awaiting more content or skill practice must not stall the other track.
    if found then selected:=array_append(selected,chosen.id); spent:=spent+chosen.minutes; end if;
  end loop;
  for chosen in select l.id,greatest(1,(l.data->>'minutes')::int) minutes from public.lessons l
    where l.published and l.data->>'track'=any(tracks) and not(l.id=any(selected))
      and l.data->>'level'=learning_private.unlocked_level(learner,l.data->>'track')
      and not exists(select 1 from jsonb_array_elements(learning_private.proficiency(learner)) e
        where e->>'track'=l.data->>'track' and e->>'level'=plan.target_level and (e->>'met')::boolean
          and l.data->>'level'=plan.target_level)
      and not exists(select 1 from public.lesson_progress p where p.user_id=learner and p.lesson_id=l.id)
    order by learning_private.skill_rank(learner,l.data->>'skill'),l.position,l.id
  loop
    if chosen.minutes<=plan.minutes-spent then selected:=array_append(selected,chosen.id); spent:=spent+chosen.minutes; end if;
    exit when spent>=plan.minutes;
  end loop;
  if cardinality(selected)=0 then return; end if;
  -- Duration is a study goal, never a guarantee or a cap on proficiency practice.
  insert into learning_private.study_days(user_id,number,target_minutes,assigned_on) values(learner,day_number,plan.minutes,today);
  insert into learning_private.study_tasks(user_id,day_number,position,lesson_id,minutes)
    select learner,day_number,x.position,x.id,(l.data->>'minutes')::int
    from unnest(selected) with ordinality x(id,position) join public.lessons l on l.id=x.id;
end;
$$;

create function public.study_level_path()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare learner uuid:=auth.uid(); plan public.learning_plans;
begin
  perform learning_private.require_learner(learner);
  perform learning_private.assign_study_day(learner);
  select * into plan from public.learning_plans where user_id=learner;
  return (select jsonb_agg(e || jsonb_build_object(
    'unlocked',learning_private.unlocked_level(learner,e->>'track')=e->>'level',
    'accessible', (e->>'rank')::int<=array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'],learning_private.unlocked_level(learner,e->>'track')),
    'lessons',(select count(*) from public.lessons l where l.published and l.data->>'track'=e->>'track' and l.data->>'level'=e->>'level'),
    'completed',(select count(*) from public.lesson_progress p join public.lessons l on l.id=p.lesson_id
      where p.user_id=learner and l.published and l.data->>'track'=e->>'track' and l.data->>'level'=e->>'level'),
    'practice_lessons',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'listening_done',coalesce(c.correct,false)) order by l.position,l.id)
      from public.lessons l left join learning_private.listening_checks c on c.user_id=learner and c.lesson_id=l.id
      where l.data->>'track'=e->>'track' and l.data->>'level'=e->>'level' and learning_private.allowed_lesson(learner,l.id)),'[]'::jsonb)
    ) order by e->>'track',(e->>'rank')::int)
    from jsonb_array_elements(learning_private.proficiency(learner)) e
    where (e->>'rank')::int between array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'],plan.start_level)
      and array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'],plan.target_level));
end;
$$;

create function public.reserve_level_practice(learner uuid, language_key text, skill_key text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare band text; attempt learning_private.level_practice; material jsonb;
begin
  perform learning_private.require_learner(learner);
  if language_key not in ('en','hi') or skill_key not in ('reading','grammar','vocabulary')
    or language_key is null or skill_key is null then raise exception 'Choose a language and practice skill'; end if;
  band:=learning_private.unlocked_level(learner,language_key);
  if band is null then raise exception 'Language is not in your plan'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(learner::text,89121));
  select * into attempt from learning_private.level_practice where user_id=learner and track=language_key
    and level=band and skill=skill_key and result is null and questions is not null order by created_at desc limit 1;
  if found then return jsonb_build_object('id',attempt.id,'ready',true,'level',band,'questions',learning_private.public_questions(attempt.questions)); end if;
  if exists(select 1 from learning_private.level_practice where user_id=learner and questions is null and created_at>now()-interval '1 minute')
    then raise exception 'Practice is being prepared. Try again in a minute'; end if;
  if (select count(*) from learning_private.level_practice where user_id=learner and created_at>=now()-interval '1 day')>=12
    then raise exception 'Daily practice limit reached. Continue tomorrow'; end if;
  select jsonb_agg(l.data order by l.position,l.id) into material from (
    select l.data,l.position,l.id from public.lessons l
    where l.published and l.data->>'track'=language_key and l.data->>'level'=band
      and learning_private.allowed_lesson(learner,l.id) order by l.position desc,l.id limit 10
  ) l;
  if material is null then raise exception 'Open your current lesson before practising this skill'; end if;
  insert into learning_private.level_practice(user_id,track,level,skill) values(learner,language_key,band,skill_key) returning * into attempt;
  return jsonb_build_object('id',attempt.id,'level',band,'lessons',material);
end;
$$;

create function public.publish_level_practice(attempt_key uuid, items jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare attempt learning_private.level_practice; item jsonb;
begin
  select * into attempt from learning_private.level_practice where id=attempt_key for update;
  if not found or attempt.result is not null then raise exception 'Practice reservation unavailable'; end if;
  if attempt.questions is not null then return learning_private.public_questions(attempt.questions); end if;
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items)<>5 or pg_column_size(items)>16000
    then raise exception 'Expected five practice questions'; end if;
  if (select count(distinct v->>'id') from jsonb_array_elements(items) v)<>5
    or (select count(distinct learning_private.normal_word(v->>'prompt')) from jsonb_array_elements(items) v)<>5
    then raise exception 'Practice questions must be distinct'; end if;
  for item in select value from jsonb_array_elements(items) loop
    if coalesce(item->>'id','')='' or item->>'skill' is distinct from attempt.skill
      or coalesce(item->>'answer','') !~ '^[0-3]$'
      or jsonb_typeof(item->'options') is distinct from 'array' or jsonb_array_length(item->'options')<>4
      or (select count(distinct learning_private.normal_word(v)) from jsonb_array_elements_text(item->'options') v)<>4
      or exists(select 1 from jsonb_array_elements_text(item->'options') v where char_length(btrim(v)) not between 1 and 240)
      or coalesce(char_length(item->>'prompt'),0) not between 8 and 450
      or coalesce(char_length(item->>'explanation'),0) not between 6 and 1500
      or not exists(select 1 from public.lessons l where l.id=item->>'lessonId' and l.data->>'track'=attempt.track
        and l.data->>'level'=attempt.level and learning_private.allowed_lesson(attempt.user_id,l.id))
      then raise exception 'Invalid practice question'; end if;
  end loop;
  update learning_private.level_practice set questions=items where id=attempt_key;
  return learning_private.public_questions(items);
end;
$$;

create function public.submit_level_practice(attempt_key uuid, picks jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare learner uuid:=auth.uid(); attempt learning_private.level_practice; item jsonb; selected int;
  points int:=0; answers jsonb:='{}'; graded jsonb;
begin
  perform learning_private.require_learner(learner);
  select * into attempt from learning_private.level_practice where id=attempt_key and user_id=learner for update;
  if not found or attempt.questions is null then raise exception 'Open your skill practice first'; end if;
  if attempt.result is not null then return attempt.result; end if;
  if jsonb_typeof(picks) is distinct from 'object' then raise exception 'Choose an answer for each question'; end if;
  for item in select value from jsonb_array_elements(attempt.questions) loop
    if coalesce(picks->>(item->>'id'),'') !~ '^[0-3]$' then raise exception 'Choose an answer for each question'; end if;
    selected:=(picks->>(item->>'id'))::int;
    if selected=(item->>'answer')::int then points:=points+1; end if;
    answers:=answers||jsonb_build_object(item->>'id',jsonb_build_object('selected',selected,'correct',item->'answer','explanation',item->'explanation'));
  end loop;
  graded:=jsonb_build_object('score',points,'total',5,'percent',points*20,'answers',answers);
  update learning_private.level_practice set result=graded where id=attempt_key;
  return graded;
end;
$$;

revoke all on function learning_private.proficiency(uuid),learning_private.unlocked_level(uuid,text),learning_private.level_access(uuid,text),learning_private.guard_start_level() from public,anon,authenticated;
revoke all on function public.study_level_path(),public.reserve_level_practice(uuid,text,text),public.publish_level_practice(uuid,jsonb),public.submit_level_practice(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.study_level_path(),public.submit_level_practice(uuid,jsonb) to authenticated;
grant execute on function public.reserve_level_practice(uuid,text,text),public.publish_level_practice(uuid,jsonb) to service_role;
create or replace function public.get_study_course()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare learner uuid:=auth.uid(); today date:=learning_private.learner_day(learner);
begin
  perform learning_private.assign_study_day(learner);
  return jsonb_build_object(
    'today',today,
    'accessible_lessons',coalesce((select jsonb_agg(l.id) from public.lessons l where learning_private.level_access(learner,l.id)),'[]'::jsonb),
    'days',coalesce((select jsonb_agg((to_jsonb(d)-'user_id') || jsonb_build_object('tasks',(
      select jsonb_agg((to_jsonb(t)-'user_id'-'day_number') || jsonb_build_object('completed_on',p.completed_day) order by t.position)
      from learning_private.study_tasks t
      left join public.lesson_progress p on (t.user_id,t.lesson_id)=(p.user_id,p.lesson_id)
      where (t.user_id,t.day_number)=(d.user_id,d.number)
    )) order by d.number) from learning_private.study_days d where d.user_id=learner),'[]'::jsonb),
    'activity',coalesce((select jsonb_object_agg(study_date,seconds) from (
      select study_date,count(*)*15 seconds from learning_private.study_ticks where user_id=learner group by study_date
    ) totals),'{}'::jsonb),
    'attempts',coalesce((select jsonb_agg(jsonb_build_object('lesson_id',lesson_id,'status',status,
      'score',score,'created_at',created_at) order by created_at desc)
      from public.lesson_attempts where user_id=learner and status in ('passed','retry')),'[]'::jsonb)
  );
end;
$$;


create or replace function public.record_gemini_call(feature_key text, model_key text, status_code integer,
  prompt_tokens integer, response_tokens integer, billed_tokens integer)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if feature_key not in ('editorial-ai','learning-tutor','weekly-review','speaking-coach','learning-planner','level-practice')
    or model_key !~ '^gemini-[a-zA-Z0-9._-]{1,72}$' or status_code not between 0 and 599
    or least(prompt_tokens,response_tokens,billed_tokens)<0
    or greatest(prompt_tokens,response_tokens,billed_tokens)>10000000 then return; end if;
  insert into learning_private.gemini_usage values(learning_private.common_today(),feature_key,model_key,1,
    (status_code<200 or status_code>=300)::int,(status_code=429)::int,prompt_tokens,response_tokens,billed_tokens)
    on conflict(day,feature,model) do update set
      requests=gemini_usage.requests+1,errors=gemini_usage.errors+excluded.errors,
      throttled=gemini_usage.throttled+excluded.throttled,input_tokens=gemini_usage.input_tokens+excluded.input_tokens,
      output_tokens=gemini_usage.output_tokens+excluded.output_tokens,total_tokens=gemini_usage.total_tokens+excluded.total_tokens;
end;
$$;


commit;
