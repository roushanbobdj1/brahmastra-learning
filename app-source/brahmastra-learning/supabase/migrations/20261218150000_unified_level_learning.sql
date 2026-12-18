-- Production migration applied as 20261218075141; source order follows the level schema migrations.
-- Compatibility for the existing owner-draft release schema. Defaults remain off on fresh installs.
alter table learning_private.level_question_bank add column if not exists owner_release_selected boolean not null default false;
alter table learning_private.level_path_settings add column if not exists owner_draft_release boolean not null default false;
create or replace function learning_private.level_release_eligible(n integer, reviewed boolean, selected boolean)
returns boolean language sql stable set search_path='' as $$
 select case when n<=500 and (select owner_draft_release from learning_private.level_path_settings where singleton) then selected else reviewed end
$$;
revoke all on function learning_private.level_release_eligible(integer,boolean,boolean) from public,anon,authenticated;
-- Unified 500-level read models. No question rows or learner history are deleted.
create or replace function public.level_dashboard()
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); o jsonb; tz text; today date; days date[]; streak integer:=0; cursor_day date; history jsonb;
begin
 perform learning_private.require_level_path(learner);
 o:=public.level_overview();
 select timezone into tz from public.profiles where user_id=learner;
 if tz is null or not exists(select 1 from pg_timezone_names where name=tz) then tz:='Asia/Kolkata'; end if;
 today:=(now() at time zone tz)::date;
 select coalesce(array_agg(distinct (finished_at at time zone tz)::date),'{}'::date[]) into days
 from learning_private.level_attempts where user_id=learner and passed and finished_at is not null;
 cursor_day:=case when today=any(days) then today else today-1 end;
 while cursor_day=any(days) loop streak:=streak+1;cursor_day:=cursor_day-1;end loop;
 select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at desc,h.id desc),'[]'::jsonb) into history
 from (select id,level_number as level,language,score,passed,jsonb_array_length(items) as total,
  (finished_at at time zone tz)::date as day,created_at
  from learning_private.level_attempts where user_id=learner and finished_at is not null
  order by created_at desc,id desc limit 100) h;
 return jsonb_build_object('overview',o,'today',today,'streak',streak,'passedToday',
  (select count(*) from learning_private.level_attempts where user_id=learner and passed and (finished_at at time zone tz)::date=today),
  'answeredToday',(select coalesce(sum((select count(*) from jsonb_object_keys(answers))),0) from learning_private.level_attempts where user_id=learner and (coalesce(finished_at,created_at) at time zone tz)::date=today),
  'history',history);
end$$;
revoke all on function public.level_dashboard() from public,anon,authenticated;
grant execute on function public.level_dashboard() to authenticated;

create or replace function public.level_study_leaderboard(category text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare learner uuid:=auth.uid();
begin
 perform learning_private.require_level_path(learner);
 if category not in ('weekly','overall','streak') then raise exception 'Invalid category'; end if;
 return (with participants as (
 select p.user_id,p.display_name,coalesce(z.name,'Asia/Kolkata') tz
 from public.learning_plans p left join public.profiles pr on pr.user_id=p.user_id
 left join pg_timezone_names z on z.name=pr.timezone
 where p.leaderboard and not exists(select 1 from learning_private.content_admins a where a.user_id=p.user_id)
 ), passed as (
 select a.user_id,a.level_number,(a.finished_at at time zone p.tz)::date as study_day
 from learning_private.level_attempts a join participants p using(user_id)
 where a.passed and a.finished_at is not null
 ), totals as (
 select p.user_id,p.display_name,(now() at time zone p.tz)::date today,
 count(distinct a.level_number) overall,count(distinct a.level_number) filter(where a.study_day>=date_trunc('week',now() at time zone p.tz)::date) weekly
 from participants p left join passed a using(user_id) group by p.user_id,p.display_name,p.tz
 ), days as (select distinct user_id,study_day from passed), grouped as (
 select user_id,study_day,study_day+row_number() over(partition by user_id order by study_day desc)::int grp from days
 ), streaks as (
 select distinct on(user_id) user_id,count(*) streak,max(study_day) last_day from grouped group by user_id,grp order by user_id,last_day desc
 ), scores as (
 select t.*,case when s.last_day>=t.today-1 then s.streak else 0 end streak from totals t left join streaks s using(user_id)
 ), ranks as (
 select *,rank() over(order by case category when 'weekly' then weekly when 'overall' then overall else streak end desc) position
 from scores where case category when 'weekly' then weekly when 'overall' then overall else streak end>0
 ) select jsonb_build_object('entries',coalesce((select jsonb_agg(jsonb_build_object('name',display_name,'position',position,'weekly',weekly,'overall',overall,'streak',streak,'mine',user_id=learner) order by position,display_name) from (select * from ranks order by position,display_name,user_id limit 100) x),'[]'::jsonb),'my_rank',(select position from ranks where user_id=learner)));
end$$;
revoke all on function public.level_study_leaderboard(text) from public,anon,authenticated;
grant execute on function public.level_study_leaderboard(text) to authenticated;

create or replace function public.admin_level_overview()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform learning_private.require_editor();
 return jsonb_build_object('settings',(select to_jsonb(s) from learning_private.level_path_settings s where singleton),
 'readyLevels',(select count(*) from learning_private.level_catalog where ready),
 'learners',(select count(*) from learning_private.level_progress),
 'attempts',(select count(*) from learning_private.level_attempts),
 'passed',(select count(*) from learning_private.level_attempts where passed),
 'bank',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from
   (select language,count(*) total,count(*) filter(where owner_release_selected) selected,count(*) filter(where reviewed) reviewed from learning_private.level_question_bank group by language order by language)x),
 'coverage',(select coalesce(jsonb_agg(to_jsonb(x) order by x.level),'[]'::jsonb) from
   (select c.level_number level,c.category,c.ready,
      count(b.id) filter(where a.language='en' and learning_private.level_release_eligible(c.level_number,b.reviewed,b.owner_release_selected)) en,
      count(b.id) filter(where a.language='hi' and learning_private.level_release_eligible(c.level_number,b.reviewed,b.owner_release_selected)) hi,
      learning_private.level_bank_target(c.level_number) target
    from learning_private.level_catalog c left join learning_private.level_questions a on a.level_number=c.level_number
    left join learning_private.level_question_bank b on b.id=a.question_id group by c.level_number,c.category,c.ready)x),
 'jobs',(select coalesce(jsonb_agg(to_jsonb(j)),'[]'::jsonb) from (select status,count(*) from learning_private.level_generation_jobs group by status)j));
end$$;
revoke all on function public.admin_level_overview() from public,anon,authenticated;
grant execute on function public.admin_level_overview() to authenticated;

-- Keep existing weekly grades and assignments, but new assignments use completed levels.
create or replace function learning_private.level_weekly_quiz(learner uuid,default_timezone text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare tz text; current_week date; edition learning_private.weekly_quizzes; lang text; selected jsonb;
begin
 perform learning_private.require_level_path(learner);
 if learner is distinct from auth.uid() then raise exception 'Learner mismatch';end if;
 select timezone into tz from public.profiles where user_id=learner;
 if tz is null or not exists(select 1 from pg_timezone_names where name=tz) then tz:='Asia/Kolkata'; end if;
 current_week:=date_trunc('week',now() at time zone tz)::date;
 perform pg_advisory_xact_lock(hashtextextended('weekly-quiz:'||learner::text,0));
 select * into edition from learning_private.weekly_quizzes where user_id=learner and week_start=current_week;
 if edition.user_id is null then
  select language into lang from public.learning_plans where user_id=learner;
  if lang not in ('en','hi','both') or lang is null then raise exception 'Choose a language';end if;
  with completed as (
   select distinct level_number from learning_private.level_attempts where user_id=learner and passed and (finished_at at time zone tz)::date between current_week and current_week+6
  ), pool as (
   select b.id,b.question,b.solution,b.language,a.level_number,
    row_number() over(partition by b.language order by random()) rn
   from completed c join learning_private.level_questions a using(level_number)
   join learning_private.level_question_bank b on b.id=a.question_id
   where learning_private.level_release_eligible(a.level_number,b.reviewed,b.owner_release_selected)
    and b.question->>'type'='mcq' and jsonb_array_length(b.question->'options')=4
    and learning_private.level_question_valid(b.question,b.solution)
    and (lang='both' or b.language=lang)
  ), picked as (select * from pool where rn<=case when lang='both' then 15 else 30 end),
  shuffled as (
   select p.*,(select jsonb_agg(value order by random()) from jsonb_array_elements_text(p.question->'options') value) opts from picked p
  )
  select jsonb_agg(jsonb_build_object('id',id,'kind',language,'skill','practice','topic','Level '||level_number,
    'prompt',case when coalesce(question->>'passage','')<>'' then question->>'passage'||E'\n\n'||(question->>'prompt') else question->>'prompt' end,
    'options',opts,'answer',(select ord-1 from jsonb_array_elements_text(opts) with ordinality x(value,ord) where value=solution->>'value'),
    'explanation',question->>'explanation') order by random()) into selected from shuffled;
  if jsonb_array_length(coalesce(selected,'[]'::jsonb))<>30 then raise exception 'Complete more levels this week to unlock the 30-question weekly test';end if;
  insert into learning_private.weekly_quizzes(user_id,week_start,questions) values(learner,current_week,selected)
  on conflict(user_id,week_start) do nothing;
  select * into edition from learning_private.weekly_quizzes where user_id=learner and week_start=current_week;
 end if;
 return jsonb_build_object('day',current_week,'questions',(select jsonb_agg(item-'answer'-'explanation' order by ord) from jsonb_array_elements(edition.questions) with ordinality x(item,ord)),'result',edition.result);
end$$;
revoke all on function learning_private.level_weekly_quiz(uuid,text) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.get_weekly_quiz(default_timezone text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  current_week date; edition learning_private.weekly_quizzes; selected jsonb; en_count integer; hi_count integer;
begin
  perform learning_private.require_learner(learner);
  if public.level_path_enabled() then return learning_private.level_weekly_quiz(learner,default_timezone); end if;
  select * into state from learning_private.practice_progress where user_id=learner;
  if not found then
    perform public.practice_overview();
    select * into state from learning_private.practice_progress where user_id=learner;
  end if;
  if not state.placed then raise exception 'Finish placement first'; end if;
  current_week := date_trunc('week',now() at time zone state.study_timezone)::date;
  perform pg_advisory_xact_lock(hashtextextended('weekly-quiz:' || learner::text,0));
  select * into edition from learning_private.weekly_quizzes where user_id=learner and week_start=current_week;
  if edition.user_id is null or (edition.result is null and exists(
    with assigned as materialized (
      select item->>'kind' as language, item->>'id' as id, lower(item->>'prompt') as prompt
      from jsonb_array_elements(edition.questions) item
    ), candidates as materialized (
      select language.code, c.id, lower(c.question->>'prompt') as prompt
      from (select distinct language as code from assigned where language in ('en','hi') order by code) language
      cross join lateral learning_private.practice_selection_pool(least(150,state.current_step),language.code) c
    )
    select 1 from assigned a where not exists(
      select 1 from candidates c where c.code=a.language and (c.id=a.id or c.prompt=a.prompt)
    )
  )) then
    select * into plan from public.learning_plans where user_id=learner;
    en_count := case when plan.language='both' then 15 when plan.language='en' then 30 else 0 end;
    hi_count := 30-en_count;
    with picked as (
      select id,question,solution,'en'::text as language
      from learning_private.select_practice_items(learner,least(150,state.current_step),'en',en_count,true)
      union all
      select id,question,solution,'hi'::text as language
      from learning_private.select_practice_items(learner,least(150,state.current_step),'hi',hi_count,true)
    ), shuffled as (
      select p.id,p.question,p.solution,p.language,
        (select jsonb_agg(value order by md5(current_week::text || ':' || p.id || ':' || value))
          from jsonb_array_elements_text(p.question->'options') value) options from picked p
    ), numbered as (
      select s.*,(select position-1 from jsonb_array_elements_text(s.options) with ordinality o(value,position)
        where value=s.solution->>'value') answer from shuffled s
    ) select jsonb_agg(jsonb_build_object('id',id,'kind',language,'skill','practice',
      'topic',learning_private.level_for_step(state.current_step),'prompt',question->>'prompt',
      'options',options,'answer',answer,'explanation',question->>'explanation') order by id)
      into selected from numbered;
    if jsonb_array_length(coalesce(selected,'[]'::jsonb))<>30 then raise exception 'Weekly practice bank is incomplete'; end if;
    insert into learning_private.weekly_quizzes(user_id,week_start,questions)
      values(learner,current_week,selected) on conflict (user_id,week_start) do update
      set questions=excluded.questions where learning_private.weekly_quizzes.result is null;
    select * into edition from learning_private.weekly_quizzes where user_id=learner and week_start=current_week;
  end if;
  return jsonb_build_object('day',current_week,
    'questions',(select jsonb_agg(item-'answer'-'explanation' order by ord)
      from jsonb_array_elements(edition.questions) with ordinality x(item,ord)),
    'result',edition.result);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.study_achievement_counts()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare learner uuid:=auth.uid();
begin
  perform learning_private.require_learner(learner);
  return jsonb_build_object(
    'practice',case when public.level_path_enabled() then (select count(distinct level_number) from learning_private.level_attempts where user_id=learner and passed and finished_at is not null) else (select count(distinct step_number) from learning_private.practice_attempts where user_id=learner and passed is true and finished_at is not null) end,
    'perfect_quiz',(select count(*) from public.quiz_results where user_id=learner and score=total and total=10),
    'news',(select count(*) from (select a.day from learning_private.current_affairs_answers a join learning_private.current_affairs_editions e using(day) where a.user_id=learner and e.status='ready' group by a.day having count(*)=10) n),
    'words',coalesce((select completed_levels from public.word_course_progress where user_id=learner),0),
    'writing',coalesce((select sum(passed_levels) from public.application_writing_progress where user_id=learner),0),
    'revision',(select count(*) from learning_private.mistake_reviews where user_id=learner)
  );
end $function$
;
CREATE OR REPLACE FUNCTION public.admin_study_health()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare today date := learning_private.common_today();
begin
  perform learning_private.require_editor();
  return jsonb_build_object(
    'students',(select count(*) from public.learning_plans p where not exists(
      select 1 from learning_private.content_admins a where a.user_id=p.user_id)),
    'active',case when exists(select 1 from learning_private.level_path_settings where enabled or limited_enabled) then (select count(distinct user_id) from learning_private.level_attempts where created_at>=now()-interval '7 days') else (select count(distinct user_id) from learning_private.practice_attempts where study_day>=today-6) end,
    'study_days',case when exists(select 1 from learning_private.level_path_settings where enabled or limited_enabled) then (select count(*) from (select distinct user_id,(finished_at at time zone 'Asia/Kolkata')::date from learning_private.level_attempts where passed) days) else (select count(*) from (select distinct user_id,study_day from learning_private.practice_attempts where passed) days) end,
    'study_hours',case when exists(select 1 from learning_private.level_path_settings where enabled or limited_enabled) then (select round(coalesce(sum(answer_count),0)::numeric/60,2) from learning_private.level_attempts a cross join lateral (select count(*) answer_count from jsonb_object_keys(a.answers)) answered) else (select round(coalesce(sum(answer_count),0)::numeric/60,2) from learning_private.practice_attempts a cross join lateral (select count(*) answer_count from jsonb_object_keys(a.answers)) answered) end,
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
$function$
;
