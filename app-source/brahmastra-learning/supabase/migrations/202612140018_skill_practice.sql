begin;
create table public.speaking_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null references public.lessons(id),
  created_at timestamptz not null default now(),
  feedback jsonb
);
create index speaking_attempts_recent on public.speaking_attempts(user_id,created_at desc);
alter table public.speaking_attempts enable row level security;
revoke all on public.speaking_attempts from public,anon,authenticated;
grant select on public.speaking_attempts to authenticated;
grant select,update on public.speaking_attempts to service_role;
create policy read_own_speaking on public.speaking_attempts for select to authenticated using ((select auth.uid())=user_id);

create function public.reserve_speaking_practice(learner uuid, lesson_key text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare lesson jsonb; attempt uuid;
begin
  perform learning_private.require_learner(learner);
  if not coalesce(learning_private.allowed_lesson(learner,lesson_key),false) then raise exception 'Lesson is locked'; end if;
  select data into lesson from public.lessons where id=lesson_key and published;
  if lesson is null then raise exception 'Lesson is unavailable'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(learner::text,89120));
  if (select count(*) from public.speaking_attempts where user_id=learner and created_at>=now()-interval '24 hours')>=8 then
    raise exception 'Daily speaking feedback limit reached';
  end if;
  insert into public.speaking_attempts(user_id,lesson_id) values(learner,lesson_key) returning id into attempt;
  return jsonb_build_object('attempt',attempt,'track',lesson->'track','level',lesson->'level',
    'prompt',coalesce(lesson#>'{speaking,prompt}',lesson->'prompt'));
end;
$$;

create table learning_private.listening_checks (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null references public.lessons(id),
  tries integer not null default 0,
  correct boolean not null default false,
  primary key(user_id,lesson_id)
);
alter table learning_private.listening_checks enable row level security;

create function public.study_listening_check(lesson_key text, picked text)
returns boolean language plpgsql security definer set search_path=''
as $$
declare learner uuid:=auth.uid(); expected text; correct_answer boolean;
begin
  perform learning_private.require_learner(learner);
  if not coalesce(learning_private.allowed_lesson(learner,lesson_key),false) then raise exception 'Lesson is locked'; end if;
  select data#>>'{examples,0,0}' into expected from public.lessons where id=lesson_key;
  if expected is null then raise exception 'No listening example'; end if;
  correct_answer:=coalesce(learning_private.normal_word(expected)=learning_private.normal_word(picked),false);
  insert into learning_private.listening_checks(user_id,lesson_id,tries,correct) values(learner,lesson_key,1,correct_answer)
    on conflict (user_id,lesson_id) do update set tries=listening_checks.tries+1,correct=listening_checks.correct or excluded.correct;
  return correct_answer;
end;
$$;

create function public.study_skill_evidence()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare learner uuid:=auth.uid();
begin
  perform learning_private.require_learner(learner);
  return jsonb_build_object(
    'writing',(select count(distinct lesson_id) from public.lesson_attempts where user_id=learner and status='passed'),
    'speaking',(select count(distinct lesson_id) from public.speaking_attempts where user_id=learner and feedback is not null),
    'listening',(select count(*) from learning_private.listening_checks where user_id=learner and correct),
    'reading',(select count(distinct (w.week_start,q->>'id')) from learning_private.weekly_quizzes w
      cross join lateral jsonb_array_elements(w.questions) q
      where w.user_id=learner and q->>'skill'='reading' and (w.result->'answers'->(q->>'id')->'selected')=(w.result->'answers'->(q->>'id')->'correct')),
    'grammar',(select count(distinct (w.week_start,q->>'id')) from learning_private.weekly_quizzes w
      cross join lateral jsonb_array_elements(w.questions) q
      where w.user_id=learner and q->>'skill'='grammar' and (w.result->'answers'->(q->>'id')->'selected')=(w.result->'answers'->(q->>'id')->'correct')),
    'vocabulary',(select count(*) from public.word_reviews where user_id=learner and strength>=4)
  );
end;
$$;

revoke execute on function public.reserve_speaking_practice(uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_speaking_practice(uuid,text) to service_role;
revoke execute on function public.study_listening_check(text,text),public.study_skill_evidence() from public,anon,authenticated;
grant execute on function public.study_listening_check(text,text),public.study_skill_evidence() to authenticated;
commit;
