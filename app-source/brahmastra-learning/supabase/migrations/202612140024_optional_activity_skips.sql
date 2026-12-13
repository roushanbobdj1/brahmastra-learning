begin;

create table learning_private.optional_activity_skips (
  user_id uuid not null references auth.users(id) on delete cascade,
  activity text not null check (activity in ('daily_quiz','weekly_test','daily_words','daily_knowledge')),
  edition date not null,
  primary key (user_id,activity,edition)
);
alter table learning_private.optional_activity_skips enable row level security;

create function learning_private.optional_activity_completed(learner uuid, activity_key text, edition_day date)
returns boolean language sql stable set search_path=''
as $$
  select case activity_key
    when 'daily_quiz' then exists(select 1 from public.quiz_results where user_id=learner and day=edition_day)
    when 'weekly_test' then exists(select 1 from learning_private.weekly_quizzes where user_id=learner and week_start=edition_day and result is not null)
    when 'daily_words' then not exists (
      select 1 from learning_private.shared_words w where w.day=edition_day and not exists(
        select 1 from learning_private.daily_word_learning l where l.user_id=learner and l.word_id=w.word_id))
    when 'daily_knowledge' then not exists (
      select 1 from learning_private.shared_editions e cross join lateral jsonb_array_elements(e.knowledge) topic
      where e.day=edition_day and not exists(select 1 from learning_private.daily_knowledge_learning l
        where l.user_id=learner and l.day=edition_day and l.article_id=topic->>'id'))
    else false
  end;
$$;

create function public.study_optional_activity(activity_key text, edition_day date default null, skipped boolean default null)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare learner uuid:=auth.uid(); current_period date; available boolean;
begin
  perform learning_private.require_learner(learner);
  if activity_key is null or activity_key not in ('daily_quiz','weekly_test','daily_words','daily_knowledge') then
    raise exception 'Choose an optional practice activity';
  end if;
  current_period:=case when activity_key='weekly_test' then date_trunc('week',learning_private.learner_day(learner))::date
    else learning_private.common_today() end;
  edition_day:=coalesce(edition_day,current_period);
  available:=edition_day=current_period and case activity_key
    when 'weekly_test' then exists(select 1 from public.lesson_progress where user_id=learner)
    when 'daily_quiz' then exists(select 1 from learning_private.shared_editions where day=edition_day and quiz is not null)
    when 'daily_words' then exists(select 1 from learning_private.shared_words where day=edition_day)
    when 'daily_knowledge' then exists(select 1 from learning_private.shared_editions where day=edition_day and knowledge is not null)
  end and not learning_private.optional_activity_completed(learner,activity_key,edition_day);
  if skipped is true then
    if not available then raise exception 'This activity is no longer available to skip'; end if;
    insert into learning_private.optional_activity_skips values(learner,activity_key,edition_day) on conflict do nothing;
  elsif skipped is false then
    delete from learning_private.optional_activity_skips where user_id=learner and activity=activity_key and edition=edition_day;
  end if;
  return jsonb_build_object('available',available,'skipped',available and exists(
    select 1 from learning_private.optional_activity_skips where user_id=learner and activity=activity_key and edition=edition_day));
end;
$$;

create function public.study_optional_skip_count()
returns bigint language plpgsql stable security definer set search_path=''
as $$
declare learner uuid:=auth.uid();
begin
  perform learning_private.require_learner(learner);
  return (select count(*) from learning_private.optional_activity_skips s
    where s.user_id=learner and not learning_private.optional_activity_completed(learner,s.activity,s.edition));
end;
$$;

revoke execute on function public.study_optional_activity(text,date,boolean),public.study_optional_skip_count() from public,anon,authenticated;
grant execute on function public.study_optional_activity(text,date,boolean),public.study_optional_skip_count() to authenticated;
commit;
