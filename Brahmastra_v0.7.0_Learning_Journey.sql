begin;

alter table public.profiles drop constraint if exists profiles_goal_check;
alter table public.profiles add constraint profiles_goal_check check (goal in (10,15,20,30,45,60));

create table public.learning_plans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 32),
  language text not null check (language in ('en','hi','both')),
  knowledge text not null check (knowledge in ('gk','current','both')),
  start_level text not null check (start_level in ('Beginner','Foundation','Intermediate','Advanced','Master')),
  target_level text not null check (target_level in ('Beginner','Foundation','Intermediate','Advanced','Master')),
  target_days integer not null check (target_days between 14 and 365),
  minutes integer not null check (minutes in (10,15,20,30,45,60)),
  leaderboard boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.word_reviews (
  user_id uuid not null references auth.users(id) on delete cascade,
  word_id text not null check (char_length(word_id) between 2 and 80),
  next_on date not null,
  strength smallint not null check (strength between 0 and 5),
  primary key (user_id, word_id)
);
create index word_reviews_due on public.word_reviews(user_id,next_on);
alter table public.learning_plans enable row level security;
alter table public.word_reviews enable row level security;
revoke all on public.learning_plans, public.word_reviews from public, anon, authenticated;
grant select, insert, update on public.learning_plans, public.word_reviews to authenticated;
create policy own_learning_plan on public.learning_plans for all to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy own_word_reviews on public.word_reviews for all to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create function public.sunday_leaderboard(week_of date default current_date)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare output jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in to view leaderboard'; end if;
  if week_of is null or week_of < current_date - 400 or week_of > current_date + 7 then raise exception 'Invalid week'; end if;
  with scores as (
    select w.user_id,p.display_name,w.week_start,
      (w.result->>'score')::integer as score,
      (w.result->>'total')::integer as total,
      row_number() over (partition by w.week_start order by
        (w.result->>'score')::integer desc,
        (w.result->>'total')::integer desc,
        w.user_id) as position
    from learning_private.weekly_quizzes w
    join public.learning_plans p on p.user_id=w.user_id
    where p.leaderboard and w.result is not null
      and w.week_start=date_trunc('week',week_of)::date
  )
  select jsonb_build_object('week',date_trunc('week',week_of)::date,
    'entries',coalesce(jsonb_agg(jsonb_build_object('position',position,'name',display_name,
      'score',score,'total',total,'mine',user_id=auth.uid()) order by position)
      filter (where position<=100),'[]'::jsonb),
    'my_rank',(select position from scores where user_id=auth.uid()))
    into output from scores;
  return output;
end
$$;
revoke execute on function public.sunday_leaderboard(date) from public, anon, authenticated;
grant execute on function public.sunday_leaderboard(date) to authenticated;
create or replace function learning_private.quiz_snapshot(mode text, period date, track text, target_level text, learner uuid)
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
  ), mistakes as (
    select response.key as id,count(*) as misses
    from public.quiz_results r cross join lateral jsonb_each(r.answers) response
    where r.user_id=learner and r.day between period-30 and period
      and response.value->>'selected' is distinct from response.value->>'correct'
    group by response.key
  ), bank as (
    select q.id,q.kind,q.data from learning_private.questions q
      where q.published and (q.kind in ('gk','skill') or q.kind=track or (track='both' and q.kind in ('en','hi')))
    union all
    select q.id,q.kind,q.data || jsonb_build_object('mode','weekly') from learning_private.weekly_language_questions q
      where mode='weekly' and (q.kind=track or (track='both' and q.kind in ('en','hi')))
  ), candidates as (
    select b.*, coalesce(s.uses,0) as recent, coalesce(m.misses,0) as misses,
      coalesce(b.data->>'scheduledFor'=period::text,false) as pinned,
      case when (b.kind=track or (track='both' and b.kind in ('en','hi'))) and b.data->>'level' is not null then
        coalesce(abs(array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'],target_level) -
          array_position(array['Beginner','Foundation','Intermediate','Advanced','Master'],b.data->>'level')),1)
        else 0 end as distance,
      (b.data->>'category'='Current affairs') is true as current_affairs,
      md5(period::text || ':' || coalesce(learner::text,'guest') || ':' || b.id) as rotation
    from bank b left join seen s on s.id=b.id left join mistakes m on m.id=b.id
    where coalesce(b.data->>'mode','both') in ('both',mode)
      and (coalesce(b.data->>'scheduledFor','')='' or (b.data->>'scheduledFor')::date<=period)
      and (b.data->>'category' is distinct from 'Current affairs' or
        ((b.data->>'eventDate')::date between period-14 and period+case when mode='weekly' then 6 else 0 end))
  ), varied as (
    select *, row_number() over (partition by kind, lower(coalesce(data->>'topic',data->>'category','starter'))
      order by pinned desc,(misses>0) desc,recent,distance,rotation,id) as topic_turn
    from candidates
  ), ranked as (
    select *, row_number() over (partition by kind order by pinned desc,(misses>0) desc,recent,
      case when kind='gk' and mod(period-date '2000-01-01',2)=0 then current_affairs::int else 0 end desc,
      distance,topic_turn,rotation,id) as slot
    from varied
  )
  select jsonb_agg(data order by case kind when 'en' then 0 when 'hi' then 1 when 'gk' then 2 else 3 end,slot)
  from ranked where slot<=case when kind=track then case when mode='weekly' then 6 else 3 end
    when track='both' and kind='en' then case when mode='weekly' then 3 else 2 end
    when track='both' and kind='hi' then case when mode='weekly' then 3 else 1 end else 1 end
$$;

create or replace function public.get_daily_quiz(default_timezone text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare learner uuid:=auth.uid(); zone text; chosen_track text; study_day date; items jsonb;
begin
  if learner is null then raise exception 'Sign in to continue'; end if;
  select p.timezone,p.track into zone,chosen_track from public.profiles p where user_id=learner;
  zone:=coalesce(zone,default_timezone);
  select coalesce((select p.language from public.learning_plans p where p.user_id=learner),chosen_track,'en') into chosen_track;
  if not learning_private.valid_timezone(zone) then raise exception 'Invalid timezone'; end if;
  study_day:=(now() at time zone zone)::date;
  select questions into items from learning_private.daily_quiz where user_id=learner and day=study_day;
  if not found then
    items:=learning_private.quiz_snapshot('daily',study_day,chosen_track,coalesce((select p.start_level from public.learning_plans p where p.user_id=learner),learning_private.level_for(learner,case when chosen_track='both' then 'en' else chosen_track end)),learner);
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
  zone:=coalesce(zone,default_timezone);
  select coalesce((select p.language from public.learning_plans p where p.user_id=learner),chosen_track,'en') into chosen_track;
  if not learning_private.valid_timezone(zone) then raise exception 'Invalid timezone'; end if;
  study_week:=date_trunc('week',now() at time zone zone)::date;
  select * into assignment from learning_private.weekly_quizzes where user_id=learner and week_start=study_week;
  if not found then
    items:=learning_private.quiz_snapshot('weekly',study_week,chosen_track,coalesce((select p.start_level from public.learning_plans p where p.user_id=learner),learning_private.level_for(learner,case when chosen_track='both' then 'en' else chosen_track end)),learner);
    if coalesce(jsonb_array_length(items),0)<>8 then raise exception 'Weekly test content is not ready'; end if;
    insert into learning_private.weekly_quizzes(user_id,week_start,questions) values(learner,study_week,items) on conflict do nothing;
    select * into assignment from learning_private.weekly_quizzes where user_id=learner and week_start=study_week;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('day',study_week,'questions',learning_private.public_questions(assignment.questions),'result',assignment.result));
end;
$$;

insert into public.lessons(id,position,data,published) values ('en-professional-letter',1000,'{"id": "en-professional-letter", "track": "en", "level": "Intermediate", "title": "Write a formal letter", "description": "Purpose, evidence, request and respectful closing.", "minutes": 15, "explanation": "State why you are writing, give relevant facts, make one specific request and close politely.", "examples": [["Subject: Request for a course certificate", "State the purpose."]], "prompt": "Write a formal letter requesting a course certificate. Include subject, reason and deadline.", "model": "Dear Coordinator, I completed the course. Could you please send my certificate by Friday? Yours sincerely, A learner."}'::jsonb,true) on conflict (id) do update set data=excluded.data,published=true;
insert into public.lessons(id,position,data,published) values ('hi-formal-application',1001,'{"id": "hi-formal-application", "track": "hi", "level": "Intermediate", "title": "औपचारिक आवेदन लिखें", "description": "विषय, कारण, अनुरोध और विनम्र समापन।", "minutes": 15, "explanation": "प्राप्तकर्ता, विषय, आवश्यक तथ्य और स्पष्ट अनुरोध लिखें। मात्रा और तिथि जाँचें।", "examples": [["विषय: अवकाश के लिए आवेदन", "विषय स्पष्ट रखें।"]], "prompt": "एक दिन के अवकाश के लिए आवेदन लिखें। संबोधन, विषय, कारण, तिथि और समापन शामिल करें।", "model": "सेवा में, प्रधानाचार्य महोदय, विषय: अवकाश के लिए आवेदन। स्वास्थ्य कारणों से मैं 15 दिसंबर को उपस्थित नहीं हो सकूँगा। कृपया मुझे एक दिन का अवकाश प्रदान करें। धन्यवाद।"}'::jsonb,true) on conflict (id) do update set data=excluded.data,published=true;
commit;
