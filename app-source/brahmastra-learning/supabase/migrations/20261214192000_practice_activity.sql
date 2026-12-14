begin;

create or replace function public.practice_history()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare learner uuid := auth.uid();
begin
  perform learning_private.require_learner(learner);
  return (select coalesce(jsonb_agg(jsonb_build_object('day',study_day,'step',step_number,
    'score',score,'total',total,'passed',passed,'attempt',attempt_number) order by study_day desc,attempt_number desc),'[]'::jsonb)
    from (select * from learning_private.practice_attempts where user_id=learner
      order by study_day desc,attempt_number desc limit 100) recent);
end;
$$;

create or replace function public.study_leaderboard(category text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare learner uuid := auth.uid(); today date := learning_private.common_today(); monday date;
begin
  perform learning_private.require_learner(learner);
  if category not in ('weekly','overall','streak') then raise exception 'Invalid category'; end if;
  monday := date_trunc('week',today)::date;
  return (
    with participants as (
      select p.user_id,p.display_name,(now() at time zone s.study_timezone)::date local_day
      from public.learning_plans p join learning_private.practice_progress s using(user_id)
      where p.leaderboard and not exists(select 1 from learning_private.content_admins a where a.user_id=p.user_id)
    ), answers as (
      select a.user_id,sum(answer_count)*60 overall,
        sum(answer_count) filter(where a.study_day>=monday)*60 weekly
      from learning_private.practice_attempts a
      cross join lateral (select count(*) answer_count from jsonb_object_keys(a.answers)) answered
      join participants p on p.user_id=a.user_id group by a.user_id
    ), passed_days as (
      select distinct a.user_id,a.study_day from learning_private.practice_attempts a
      join participants p on p.user_id=a.user_id where a.passed
    ), streak_rows as (
      select d.user_id,d.study_day,d.study_day+row_number() over(partition by d.user_id order by d.study_day desc)::int grp
      from passed_days d
    ), streaks as (
      select distinct on (s.user_id) s.user_id,count(*) streak,max(s.study_day) last_day
      from streak_rows s group by s.user_id,s.grp order by s.user_id,last_day desc
    ), counts as (
      select p.user_id,p.display_name,coalesce(a.overall,0) overall,coalesce(a.weekly,0) weekly,
        case when k.last_day>=p.local_day-1 then k.streak else 0 end streak
      from participants p left join answers a using(user_id) left join streaks k using(user_id)
    ), ranks as (
      select *,rank() over(order by case category when 'weekly' then weekly when 'overall' then overall else streak end desc) position
      from counts where case category when 'weekly' then weekly when 'overall' then overall else streak end>0
    )
    select jsonb_build_object('entries',coalesce((select jsonb_agg(jsonb_build_object(
      'name',display_name,'position',position,'weekly',weekly,'overall',overall,'streak',streak,'mine',user_id=learner)
      order by position,display_name) from (select * from ranks order by position,display_name,user_id limit 100) leaders),'[]'::jsonb),
      'my_rank',(select position from ranks where user_id=learner))
  );
end;
$$;

create or replace function public.admin_study_health()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare today date := learning_private.common_today();
begin
  perform learning_private.require_editor();
  return jsonb_build_object(
    'students',(select count(*) from public.learning_plans p where not exists(
      select 1 from learning_private.content_admins a where a.user_id=p.user_id)),
    'active',(select count(distinct user_id) from learning_private.practice_attempts where study_day>=today-6),
    'study_days',(select count(*) from (select distinct user_id,study_day from learning_private.practice_attempts where passed) days),
    'study_hours',(select round(coalesce(sum(answer_count),0)::numeric/60,2) from learning_private.practice_attempts a
      cross join lateral (select count(*) answer_count from jsonb_object_keys(a.answers)) answered),
    'quiz_editions',(select count(*) from learning_private.shared_editions where quiz is not null),
    'word_editions',(select count(distinct day) from learning_private.shared_words),
    'knowledge_editions',(select count(*) from learning_private.shared_editions where knowledge is not null),
    'today',(select jsonb_build_object('quiz',coalesce(jsonb_array_length(quiz),0),
      'words',(select count(*) from learning_private.shared_words where day=today),
      'knowledge',coalesce(jsonb_array_length(knowledge),0)) from learning_private.shared_editions where day=today),
    'tomorrow',(select jsonb_build_object('quiz',coalesce(jsonb_array_length(quiz),0),
      'words',(select count(*) from learning_private.shared_words where day=today+1),
      'knowledge',coalesce(jsonb_array_length(knowledge),0)) from learning_private.shared_editions where day=today+1));
end;
$$;
revoke execute on function public.practice_history(),public.study_leaderboard(text),public.admin_study_health() from public,anon;
grant execute on function public.practice_history(),public.study_leaderboard(text),public.admin_study_health() to authenticated;
commit;
