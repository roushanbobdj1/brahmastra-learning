begin;
create table public.word_course_progress (
 user_id uuid primary key references auth.users(id) on delete cascade,
 completed_levels integer not null default 0 check (completed_levels between 0 and 520)
);
alter table public.word_course_progress enable row level security;
revoke all on public.word_course_progress from public,anon,authenticated;

create table public.word_course_attempts (
 user_id uuid not null references auth.users(id) on delete cascade,
 study_day date not null,
 attempt smallint not null check (attempt between 1 and 3),
 level_index integer not null check (level_index between 1 and 520),
 score smallint not null check (score between 0 and 10),
 primary key(user_id,study_day,attempt)
);
alter table public.word_course_attempts enable row level security;
revoke all on public.word_course_attempts from public,anon,authenticated;

create function public.word_course_state()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare learner uuid:=auth.uid(); completed integer; today date; attempts integer;
begin
 perform learning_private.require_learner(learner);
 select p.completed_levels into completed from public.word_course_progress p where p.user_id=learner;
 completed:=coalesce(completed,0);
 today:=learning_private.learner_day(learner);
 select count(*) into attempts from public.word_course_attempts a where a.user_id=learner and a.study_day=today;
 return jsonb_build_object('completed',completed,'attempts_today',attempts,
   'words',coalesce((select jsonb_agg(jsonb_build_object('word',w.word,'meaning',w.meaning,'example',w.example,'clue',w.clue,'position',w.position) order by w.position)
   from public.word_course_words w where w.letter=chr(97+completed/20) and w.level=completed%20+1),'[]'::jsonb));
end $$;

create function public.word_course_grade(picks jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare learner uuid:=auth.uid(); completed integer; today date; attempts integer; w record; score integer:=0; answer text; answers jsonb:='[]'::jsonb; correct boolean;
begin
 perform learning_private.require_learner(learner);
 if jsonb_typeof(picks) is distinct from 'array' or jsonb_array_length(picks)<>10 or pg_column_size(picks)>4000 then raise exception 'Answer ten questions'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(learner::text,421920));
 insert into public.word_course_progress(user_id) values(learner) on conflict do nothing;
 select p.completed_levels into completed from public.word_course_progress p where p.user_id=learner for update;
 if completed>=520 then raise exception 'Word course complete'; end if;
 today:=learning_private.learner_day(learner);
 select count(*) into attempts from public.word_course_attempts a where a.user_id=learner and a.study_day=today;
 if attempts>=3 then raise exception 'Three tests used today. Return tomorrow'; end if;
 for w in select * from public.word_course_words where letter=chr(97+completed/20) and level=completed%20+1 order by position loop
   answer:=lower(trim(picks->>(w.position-1)));
   if answer is null or answer !~ '^[a-z][a-z -]{0,79}$' then raise exception 'Write all ten English words'; end if;
   correct:=answer=lower(w.word);
   if correct then score:=score+1; end if;
   answers:=answers || jsonb_build_array(jsonb_build_object('position',w.position,'correct',correct,'word',w.word));
 end loop;
 if jsonb_array_length(answers)<>10 then raise exception 'Word bank incomplete'; end if;
 insert into public.word_course_attempts(user_id,study_day,attempt,level_index,score)
 values(learner,today,attempts+1,completed+1,score);
 if score>=9 then update public.word_course_progress set completed_levels=completed+1 where user_id=learner; end if;
 return jsonb_build_object('score',score,'passed',score>=9,'completed',completed+case when score>=9 then 1 else 0 end,
   'attempts_today',attempts+1,'answers',answers);
end $$;
revoke execute on function public.word_course_state(),public.word_course_grade(jsonb) from public,anon,authenticated;
grant execute on function public.word_course_state(),public.word_course_grade(jsonb) to authenticated;
commit;
