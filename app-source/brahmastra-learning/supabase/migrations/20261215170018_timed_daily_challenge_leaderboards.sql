-- Timed daily challenges: first open through final answer/submit; no client-supplied scores or times.
create table learning_private.timed_challenge_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('current_affairs','daily_quiz')),
  day date not null,
  started_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  score integer,
  total integer,
  primary key (user_id,kind,day),
  check ((finished_at is null and score is null and total is null) or
    (finished_at is not null and finished_at >= started_at and score is not null and total = 10 and score between 0 and total))
);
alter table learning_private.timed_challenge_attempts enable row level security;
revoke all on learning_private.timed_challenge_attempts from public,anon,authenticated;
create index timed_challenge_daily_board_idx on learning_private.timed_challenge_attempts(kind,day) where finished_at is not null;

create function learning_private.challenge_timing(learner uuid, challenge text, edition_day date)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('startedAt',a.started_at,'finishedAt',a.finished_at)
  from learning_private.timed_challenge_attempts a
  where a.user_id=learner and a.kind=challenge and a.day=edition_day
$$;
revoke all on function learning_private.challenge_timing(uuid,text,date) from public,anon,authenticated;

-- Opening today's questions is the first timed event. A reload never resets it.
create or replace function public.get_current_affairs()
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); today date:=learning_private.common_today(); result jsonb;
begin
  perform learning_private.require_learner(learner);
  if exists(select 1 from learning_private.current_affairs_editions where day=today and status='ready')
     and not exists(select 1 from learning_private.current_affairs_answers where user_id=learner and day=today) then
    insert into learning_private.timed_challenge_attempts(user_id,kind,day)
      values(learner,'current_affairs',today) on conflict do nothing;
  end if;
  select jsonb_build_object('day',today,'status','ready','publishedAt',e.published_at,
    'timing',learning_private.challenge_timing(learner,'current_affairs',today),
    'questions',(select jsonb_agg((q.value - 'answer' - 'explanationEn' - 'explanationHi') ||
      case when a.selected is null then '{}'::jsonb else jsonb_build_object('selected',a.selected,
        'answer',q.value->'answer','explanationEn',q.value->'explanationEn','explanationHi',q.value->'explanationHi') end order by (q.value->>'id')::integer)
      from jsonb_array_elements(e.questions) q(value)
      left join learning_private.current_affairs_answers a on a.user_id=learner and a.day=today and a.question_id=(q.value->>'id')::integer))
  into result from learning_private.current_affairs_editions e where e.day=today and e.status='ready';
  return coalesce(result,jsonb_build_object('day',today,'status','preparing','questions','[]'::jsonb));
end $$;

-- Include the edition in answer requests so a stale tab cannot submit yesterday's question into today.
create function public.answer_current_affair_for_day(edition_day date, question_id integer, selected_option integer)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform learning_private.require_learner(auth.uid());
  if edition_day is distinct from learning_private.common_today() then
    raise exception 'A new news edition is available. Refresh to open today''s questions.';
  end if;
  return public.answer_current_affair(question_id,selected_option);
end $$;
revoke all on function public.answer_current_affair_for_day(date,integer,integer) from public,anon;
grant execute on function public.answer_current_affair_for_day(date,integer,integer) to authenticated;

create or replace function public.get_daily_quiz(default_timezone text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); today date:=learning_private.common_today(); items jsonb; graded jsonb;
begin
  perform learning_private.require_learner(learner);
  select questions into items from learning_private.daily_quiz where user_id=learner and day=today;
  if not found then
    if not exists(select 1 from learning_private.shared_editions where day=today and quiz is not null) then
      perform public.prepare_shared_edition(today);
    end if;
    insert into learning_private.daily_quiz(user_id,day,questions)
      select learner,day,quiz from learning_private.shared_editions where day=today and quiz is not null
      on conflict do nothing;
    select questions into items from learning_private.daily_quiz where user_id=learner and day=today;
  end if;
  if items is null then raise exception 'The common Daily Quiz is still being prepared'; end if;
  select to_jsonb(r)-'user_id' into graded from public.quiz_results r where r.user_id=learner and r.day=today;
  if graded is null and jsonb_array_length(items)=10 and exists (
    select 1 from learning_private.shared_editions where day=today and quiz=items
  ) then
    insert into learning_private.timed_challenge_attempts(user_id,kind,day)
      values(learner,'daily_quiz',today) on conflict do nothing;
  end if;
  return jsonb_build_object('day',today,'questions',learning_private.public_questions(items),'result',graded,
    'timing',learning_private.challenge_timing(learner,'daily_quiz',today));
end $$;

-- The first ten saved, immutable answers determine the score. Serialize completion per attempt.
create function learning_private.finish_news_challenge()
returns trigger language plpgsql set search_path='' as $$
declare answered integer; points integer;
begin
  if new.day<>learning_private.common_today() then return new; end if;
  perform 1 from learning_private.timed_challenge_attempts
    where user_id=new.user_id and kind='current_affairs' and day=new.day and finished_at is null for update;
  if not found then return new; end if;
  select count(*)::int,count(*) filter(where a.selected=(q.value->>'answer')::integer)::int into answered,points
  from learning_private.current_affairs_editions e
  cross join lateral jsonb_array_elements(e.questions) q(value)
  join learning_private.current_affairs_answers a on a.user_id=new.user_id and a.day=new.day and a.question_id=(q.value->>'id')::integer
  where e.day=new.day and e.status='ready';
  if answered=10 then
    update learning_private.timed_challenge_attempts
      set finished_at=greatest(started_at,clock_timestamp()),score=points,total=answered
      where user_id=new.user_id and kind='current_affairs' and day=new.day and finished_at is null;
  end if;
  return new;
end $$;
revoke all on function learning_private.finish_news_challenge() from public,anon,authenticated;
create trigger timed_news_finish after insert on learning_private.current_affairs_answers
  for each row execute function learning_private.finish_news_challenge();

-- Daily Quiz scores are already computed from the stored question set by submit_daily_quiz.
create function learning_private.finish_quiz_challenge()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.day=learning_private.common_today() and new.total=10 then
    update learning_private.timed_challenge_attempts
      set finished_at=greatest(started_at,clock_timestamp()),score=new.score,total=new.total
      where user_id=new.user_id and kind='daily_quiz' and day=new.day and finished_at is null;
  end if;
  return new;
end $$;
revoke all on function learning_private.finish_quiz_challenge() from public,anon,authenticated;
create trigger timed_quiz_finish after insert on public.quiz_results
  for each row execute function learning_private.finish_quiz_challenge();

-- Only completed first attempts of opted-in learners; names, never emails or user IDs.
create function public.get_challenge_leaderboard(challenge text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare learner uuid:=auth.uid(); today date:=learning_private.common_today();
begin
  perform learning_private.require_learner(learner);
  if challenge is null or challenge not in ('current_affairs','daily_quiz') then raise exception 'Invalid challenge'; end if;
  return (
    with completed as (
      select a.user_id,p.display_name as name,a.score,a.total,
        greatest(1,ceil(extract(epoch from (a.finished_at-a.started_at))))::integer as seconds
      from learning_private.timed_challenge_attempts a join public.learning_plans p using(user_id)
      where a.kind=challenge and a.day=today and a.finished_at is not null and p.leaderboard
        and not exists(select 1 from learning_private.content_admins c where c.user_id=a.user_id)
    ), ranked as (
      select *,rank() over(order by score desc,seconds asc) as position from completed
    ), presented as (
      select *,jsonb_build_object('position',position,'name',name,'score',score,'total',total,'seconds',seconds,'mine',user_id=learner) as entry
      from ranked
    )
    select jsonb_build_object('day',today,'opted',coalesce((select leaderboard from public.learning_plans where user_id=learner),false),
      'entries',coalesce((select jsonb_agg(entry order by position,name,user_id) from
        (select * from presented order by position,name,user_id limit 100) top),'[]'::jsonb),
      'my_entry',(select entry from presented where user_id=learner))
  );
end $$;
revoke all on function public.get_challenge_leaderboard(text) from public,anon;
grant execute on function public.get_challenge_leaderboard(text) to authenticated;
revoke all on function public.get_current_affairs(),public.get_daily_quiz(text) from public,anon;
grant execute on function public.get_current_affairs(),public.get_daily_quiz(text) to authenticated;
