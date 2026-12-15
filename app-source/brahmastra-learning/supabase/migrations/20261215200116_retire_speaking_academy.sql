-- Permanently retire the standalone Speaking Academy only, preserving all other learning flows.
-- Keep any unexpected historical rows private instead of destroying them.
create or replace function public.study_achievement_counts()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare learner uuid:=auth.uid();
begin
  perform learning_private.require_learner(learner);
  return jsonb_build_object(
    'practice',(select count(distinct step_number) from learning_private.practice_attempts where user_id=learner and passed is true and finished_at is not null),
    'perfect_quiz',(select count(*) from public.quiz_results where user_id=learner and score=total and total=10),
    'news',(select count(*) from (select a.day from learning_private.current_affairs_answers a join learning_private.current_affairs_editions e using(day) where a.user_id=learner and e.status='ready' group by a.day having count(*)=10) n),
    'words',coalesce((select completed_levels from public.word_course_progress where user_id=learner),0),
    'writing',coalesce((select sum(passed_levels) from public.application_writing_progress where user_id=learner),0),
    'revision',(select count(*) from learning_private.mistake_reviews where user_id=learner)
  );
end $$;
revoke all on function public.study_achievement_counts() from public,anon;
grant execute on function public.study_achievement_counts() to authenticated;
drop function if exists public.study_speaking_academy();
drop function if exists public.study_mark_speaking_practice(text,text);
drop function if exists public.reserve_speaking_lab(uuid,text,text);
drop function if exists public.finish_speaking_lab(uuid,uuid);
drop function if exists public.finish_speaking_academy(uuid,uuid,text,text,text);
do $$
begin
 lock table learning_private.speaking_lab_attempts,learning_private.speaking_self_practice in access exclusive mode;
 if not exists(select 1 from learning_private.speaking_lab_attempts) then
   drop table learning_private.speaking_lab_attempts;
 else
   revoke all on learning_private.speaking_lab_attempts from public,anon,authenticated;
 end if;
 if not exists(select 1 from learning_private.speaking_self_practice) then
   drop table learning_private.speaking_self_practice;
 else
   revoke all on learning_private.speaking_self_practice from public,anon,authenticated;
 end if;
end $$;
