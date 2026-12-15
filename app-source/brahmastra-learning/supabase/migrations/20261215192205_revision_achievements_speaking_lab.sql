-- Private, self-paced revision acknowledgements and quota-limited audio coaching.
create table learning_private.mistake_reviews (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_key text not null check(item_key ~ '^[0-9a-f]{32}$'),
  reviewed_at timestamptz not null default now(),
  primary key(user_id,item_key)
);
alter table learning_private.mistake_reviews enable row level security;
revoke all on learning_private.mistake_reviews from public,anon,authenticated;

create table learning_private.speaking_lab_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  language text not null check(language in ('en','hi')),
  topic text not null check(topic in ('introduce','routine','request','directions','yesterday','opinion')),
  created_at timestamptz not null default now(),
  coached_at timestamptz
);
alter table learning_private.speaking_lab_attempts enable row level security;
revoke all on learning_private.speaking_lab_attempts from public,anon,authenticated;
create index speaking_lab_owner_recent on learning_private.speaking_lab_attempts(user_id,created_at desc);

-- Never reveal unfinished practice, or today's shared ranked quiz/news answer keys.
create function public.study_revision_items()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare learner uuid:=auth.uid(); today date:=learning_private.common_today();
begin
  perform learning_private.require_learner(learner);
  return (
    with attempts as (
      select * from learning_private.practice_attempts a where a.user_id=learner and a.finished_at is not null
      order by a.finished_at desc limit 30
    ), practice as (
      select distinct on (q.value->>'id') md5('practice:'||(q.value->>'id')) as key,
        'practice'::text as source,(a.finished_at at time zone 'Asia/Kolkata')::date as day,
        q.value->>'prompt' as prompt,coalesce(q.value->>'language','en') as language,
        coalesce(q.value->'options','[]'::jsonb) as options,
        f.value->'solution' as solution,coalesce(f.value->>'explanation','') as explanation,
        coalesce(f.value->>'revision','') as tip
      from attempts a cross join lateral jsonb_array_elements(a.items) q(value)
      cross join lateral (select a.answers->(q.value->>'id') value) f
      where f.value->>'correct'='false' and f.value->'solution' is not null
      order by q.value->>'id',a.finished_at desc
    ), quizzes as (
      select md5('quiz:'||r.day::text||':'||(q.value->>'id')) as key,'quiz'::text as source,r.day,
        q.value->>'prompt' as prompt,case when q.value->>'kind'='hi' then 'hi' else 'en' end as language,
        q.value->'options' as options,q.value->'options'->((g.value->>'correct')::integer) as solution,
        coalesce(g.value->>'explanation','') as explanation,''::text as tip
      from public.quiz_results r join learning_private.daily_quiz d using(user_id,day)
      cross join lateral jsonb_array_elements(d.questions) q(value)
      cross join lateral (select r.answers->(q.value->>'id') value) g
      where r.user_id=learner and r.day between today-30 and today-1
        and g.value->>'selected'<>g.value->>'correct' and g.value->>'correct' ~ '^[0-3]$'
    ), news as (
      select md5('news:'||a.day::text||':'||a.question_id::text) as key,'news'::text as source,a.day,
        q.value#>>'{en,question}' as prompt,'en'::text as language,
        q.value#>'{en,options}' as options,(q.value#>'{en,options}')->((q.value->>'answer')::integer) as solution,
        coalesce(q.value->>'explanationEn','') as explanation,''::text as tip
      from learning_private.current_affairs_answers a join learning_private.current_affairs_editions e using(day)
      cross join lateral jsonb_array_elements(e.questions) q(value)
      where a.user_id=learner and a.day between today-30 and today-1 and e.status='ready'
        and (q.value->>'id')::integer=a.question_id and a.selected<>(q.value->>'answer')::integer
    ), recent as (
      select * from (select * from practice union all select * from quizzes union all select * from news) x
      where prompt is not null and solution is not null order by day desc,key limit 100
    )
    select coalesce(jsonb_agg(to_jsonb(x)||jsonb_build_object('reviewed',m.item_key is not null) order by x.day desc,x.key),'[]'::jsonb)
      from recent x left join learning_private.mistake_reviews m on m.user_id=learner and m.item_key=x.key
  );
end $$;
revoke all on function public.study_revision_items() from public,anon;
grant execute on function public.study_revision_items() to authenticated;

create function public.study_mark_revision(revision_key text, reviewed boolean)
returns void language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid();
begin
  perform learning_private.require_learner(learner);
  if revision_key is null or reviewed is null or not exists(
    select 1 from jsonb_array_elements(public.study_revision_items()) x where x->>'key'=revision_key
  ) then raise exception 'Revision item unavailable'; end if;
  if reviewed then
    insert into learning_private.mistake_reviews(user_id,item_key) values(learner,revision_key) on conflict do nothing;
  else delete from learning_private.mistake_reviews where user_id=learner and item_key=revision_key;
  end if;
end $$;
revoke all on function public.study_mark_revision(text,boolean) from public,anon;
grant execute on function public.study_mark_revision(text,boolean) to authenticated;

-- Only the authenticated Edge Function can reserve or finish a call.
create function public.reserve_speaking_lab(learner uuid, lang text, topic_key text)
returns uuid language plpgsql security definer set search_path='' as $$
declare attempt uuid;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required';end if;
  perform learning_private.require_learner(learner);
  perform pg_advisory_xact_lock(hashtextextended(learner::text,89128));
  if exists(select 1 from learning_private.speaking_lab_attempts where user_id=learner and created_at>now()-interval '60 seconds')
    or (select count(*) from learning_private.speaking_lab_attempts where user_id=learner and created_at>now()-interval '24 hours')>=5
  then return null;end if;
  insert into learning_private.speaking_lab_attempts(user_id,language,topic) values(learner,lang,topic_key) returning id into attempt;
  return attempt;
end $$;
create function public.finish_speaking_lab(learner uuid, attempt_key uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.role()<>'service_role' then raise exception 'Service role required';end if;
  update learning_private.speaking_lab_attempts set coached_at=now() where id=attempt_key and user_id=learner and coached_at is null;
end $$;
revoke all on function public.reserve_speaking_lab(uuid,text,text),public.finish_speaking_lab(uuid,uuid) from public,anon,authenticated;
grant execute on function public.reserve_speaking_lab(uuid,text,text),public.finish_speaking_lab(uuid,uuid) to service_role;

-- Achievements reflect existing learner records, never modify grades or rank.
create function public.study_achievement_counts()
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
    'revision',(select count(*) from learning_private.mistake_reviews where user_id=learner),
    'speaking',(select count(*) from learning_private.speaking_lab_attempts where user_id=learner and coached_at is not null)
  );
end $$;
revoke all on function public.study_achievement_counts() from public,anon;
grant execute on function public.study_achievement_counts() to authenticated;
