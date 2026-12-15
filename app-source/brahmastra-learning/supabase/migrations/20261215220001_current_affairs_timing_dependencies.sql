-- Install Current Affairs timing only after its edition and answer tables exist.
-- Safe on production databases where the original combined migration already ran.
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
create or replace function public.answer_current_affair_for_day(edition_day date, question_id integer, selected_option integer)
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

-- The first ten saved, immutable answers determine the score. Serialize completion per attempt.
create or replace function learning_private.finish_news_challenge()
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
drop trigger if exists timed_news_finish on learning_private.current_affairs_answers;
create trigger timed_news_finish after insert on learning_private.current_affairs_answers
  for each row execute function learning_private.finish_news_challenge();

revoke all on function public.get_current_affairs() from public,anon;
grant execute on function public.get_current_affairs() to authenticated;
