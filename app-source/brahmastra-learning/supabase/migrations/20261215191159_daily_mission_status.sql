-- Read-only personal mission status. Does not start timed attempts.
create function public.study_daily_missions()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare learner uuid:=auth.uid(); today date:=learning_private.common_today();
begin
  perform learning_private.require_learner(learner);
  return jsonb_build_object('day',today,
    'quiz_done',exists(select 1 from public.quiz_results r where r.user_id=learner and r.day=today),
    'quiz_ready',exists(select 1 from learning_private.shared_editions e where e.day=today and e.quiz is not null)
      or exists(select 1 from learning_private.daily_quiz q where q.user_id=learner and q.day=today),
    'news_ready',exists(select 1 from learning_private.current_affairs_editions e where e.day=today and e.status='ready'),
    'news_answered',(select count(*) from learning_private.current_affairs_answers a join learning_private.current_affairs_editions e on e.day=a.day and e.status='ready'
      where a.user_id=learner and a.day=today));
end $$;
revoke all on function public.study_daily_missions() from public,anon;
grant execute on function public.study_daily_missions() to authenticated;
