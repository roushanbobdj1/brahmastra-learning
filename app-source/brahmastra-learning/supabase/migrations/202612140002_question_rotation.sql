begin;

create function learning_private.quiz_snapshot(mode text, period date, track text, target_level text, learner uuid)
returns jsonb language sql stable set search_path = ''
as $$
  with history as (
    select questions from learning_private.daily_quiz
      where user_id=learner and day between period-21 and period
    union all
    select questions from learning_private.weekly_quizzes
      where user_id=learner and week_start between period-35 and period
  ), seen as (
    select item->>'id' as id,count(*) as uses
    from history cross join lateral jsonb_array_elements(questions) item group by 1
  ), bank as (
    select q.id,q.kind,q.data from learning_private.questions q
      where q.published and q.kind in (track,'gk','skill')
    union all
    select q.id,q.kind,q.data || jsonb_build_object('mode','weekly') from learning_private.weekly_language_questions q
      where mode='weekly' and q.kind=track
  ), candidates as (
    select b.*, coalesce(s.uses,0) as recent,
      coalesce(b.data->>'scheduledFor'=period::text,false) as pinned,
      case when b.kind=track and b.data->>'level' is not null then
        coalesce(abs(array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'],target_level) -
          array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'],b.data->>'level')),1)
        else 0 end as distance,
      (b.data->>'category'='Current affairs') is true as current_affairs,
      md5(period::text || ':' || coalesce(learner::text,'guest') || ':' || b.id) as rotation
    from bank b left join seen s on s.id=b.id
    where coalesce(b.data->>'mode','both') in ('both',mode)
      and (coalesce(b.data->>'scheduledFor','')='' or (b.data->>'scheduledFor')::date<=period)
      and (b.data->>'category' is distinct from 'Current affairs' or
        ((b.data->>'eventDate')::date between period-14 and period+case when mode='weekly' then 6 else 0 end))
  ), varied as (
    select *, row_number() over (partition by kind, lower(coalesce(data->>'topic',data->>'category','starter'))
      order by pinned desc,recent,distance,rotation,id) as topic_turn
    from candidates
  ), ranked as (
    select *, row_number() over (partition by kind order by pinned desc,recent,
      case when kind='gk' and mod(period-date '2000-01-01',2)=0 then current_affairs::int else 0 end desc,
      distance,topic_turn,rotation,id) as slot
    from varied
  )
  select jsonb_agg(data order by case kind when track then 0 when 'gk' then 1 else 2 end,slot)
  from ranked where slot<=case when kind=track then case when mode='weekly' then 6 else 3 end else 1 end
$$;

create function learning_private.level_for(learner uuid, track text)
returns text language sql stable set search_path = ''
as $$
 select coalesce((select u.raw_user_meta_data->>case when track='en' then 'brahmastra_english_starting_level'
   else 'brahmastra_hindi_starting_level' end from auth.users u where u.id=learner),'Beginner')
$$;

create function learning_private.public_questions(items jsonb)
returns jsonb language sql immutable set search_path = ''
as $$
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',item->'id','kind',item->'kind','prompt',item->'prompt',
    'options',item->'options','source',item->'source','eventDate',item->'eventDate','verifiedAt',item->'verifiedAt')) order by ordinal)
  from jsonb_array_elements(items) with ordinality q(item,ordinal)
$$;

create or replace function public.get_daily_quiz(default_timezone text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare learner uuid:=auth.uid(); zone text; chosen_track text; study_day date; items jsonb;
begin
  if learner is null then raise exception 'Sign in to continue'; end if;
  select p.timezone,p.track into zone,chosen_track from public.profiles p where user_id=learner;
  zone:=coalesce(zone,default_timezone); chosen_track:=coalesce(chosen_track,'en');
  if not learning_private.valid_timezone(zone) then raise exception 'Invalid timezone'; end if;
  study_day:=(now() at time zone zone)::date;
  select questions into items from learning_private.daily_quiz where user_id=learner and day=study_day;
  if not found then
    items:=learning_private.quiz_snapshot('daily',study_day,chosen_track,learning_private.level_for(learner,chosen_track),learner);
    if coalesce(jsonb_array_length(items),0)<>5 then raise exception 'Daily quiz content is not ready'; end if;
    insert into learning_private.daily_quiz(user_id,day,questions) values(learner,study_day,items) on conflict do nothing;
    select questions into items from learning_private.daily_quiz where user_id=learner and day=study_day;
  end if;
  return jsonb_build_object('day',study_day,'questions',learning_private.public_questions(items));
end;
$$;

create or replace function public.get_weekly_quiz(default_timezone text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare learner uuid:=auth.uid(); zone text; chosen_track text; study_week date; assignment learning_private.weekly_quizzes; items jsonb;
begin
  if learner is null then raise exception 'Sign in to continue'; end if;
  select p.timezone,p.track into zone,chosen_track from public.profiles p where user_id=learner;
  zone:=coalesce(zone,default_timezone); chosen_track:=coalesce(chosen_track,'en');
  if not learning_private.valid_timezone(zone) then raise exception 'Invalid timezone'; end if;
  study_week:=date_trunc('week',now() at time zone zone)::date;
  select * into assignment from learning_private.weekly_quizzes where user_id=learner and week_start=study_week;
  if not found then
    items:=learning_private.quiz_snapshot('weekly',study_week,chosen_track,learning_private.level_for(learner,chosen_track),learner);
    if coalesce(jsonb_array_length(items),0)<>8 then raise exception 'Weekly test content is not ready'; end if;
    insert into learning_private.weekly_quizzes(user_id,week_start,questions) values(learner,study_week,items) on conflict do nothing;
    select * into assignment from learning_private.weekly_quizzes where user_id=learner and week_start=study_week;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('day',study_week,'questions',learning_private.public_questions(assignment.questions),'result',assignment.result));
end;
$$;

create table learning_private.guest_quiz_editions (
  id uuid not null unique default gen_random_uuid(),
  mode text not null,
  period date not null,
  track text not null,
  level text not null,
  questions jsonb not null,
  primary key(mode,period,track,level)
);
alter table learning_private.guest_quiz_editions enable row level security;

create function public.guest_quiz_edition(quiz_mode text, quiz_period date, chosen_track text, chosen_level text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare edition learning_private.guest_quiz_editions; today date:=(now() at time zone 'UTC')::date; items jsonb;
begin
  if quiz_mode is null or quiz_mode not in ('daily','weekly') or chosen_track is null or chosen_track not in ('en','hi')
    or chosen_level is null or chosen_level not in ('Beginner','Foundation','Intermediate','Advanced','Master')
    or quiz_period is null or quiz_period not between (case when quiz_mode='weekly' then today-7 else today-1 end) and today+1
    or (quiz_mode='weekly' and extract(isodow from quiz_period)<>1) then raise exception 'Invalid quiz edition'; end if;
  select * into edition from learning_private.guest_quiz_editions
    where mode=quiz_mode and period=quiz_period and track=chosen_track and level=chosen_level;
  if not found then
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
$$;

create function public.grade_guest_edition(edition_id uuid,picks jsonb)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare edition learning_private.guest_quiz_editions; item jsonb; selected integer; correct integer; points integer:=0; feedback jsonb:='{}';
begin
  select * into edition from learning_private.guest_quiz_editions where id=edition_id;
  if not found then raise exception 'This quiz edition has expired'; end if;
  if jsonb_typeof(picks) is distinct from 'object' or pg_column_size(picks)>4096 then raise exception 'Choose every answer'; end if;
  for item in select jsonb_array_elements(edition.questions) loop
    if coalesce(picks->>(item->>'id'),'') !~ '^[0-3]$' then raise exception 'Choose every answer'; end if;
    selected:=(picks->>(item->>'id'))::int; correct:=(item->>'answer')::int;
    if selected>=jsonb_array_length(item->'options') then raise exception 'Choose a valid answer'; end if;
    points:=points+(selected=correct)::int;
    feedback:=feedback||jsonb_build_object(item->>'id',jsonb_build_object('selected',selected,'correct',correct,'explanation',item->'explanation'));
  end loop;
  return jsonb_build_object('day',edition.period,'score',points,'total',jsonb_array_length(edition.questions),'answers',feedback);
end;
$$;

revoke execute on function public.guest_quiz_edition(text,date,text,text),public.grade_guest_edition(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.guest_quiz_edition(text,date,text,text),public.grade_guest_edition(uuid,jsonb) to anon,authenticated;
commit;
