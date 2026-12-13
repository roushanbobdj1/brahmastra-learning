begin;

create table learning_private.weekly_language_questions (
  id text primary key,
  kind text not null check (kind in ('en', 'hi')),
  data jsonb not null
);

create table learning_private.weekly_quizzes (
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  questions jsonb not null,
  result jsonb,
  primary key (user_id, week_start)
);
alter table learning_private.weekly_language_questions enable row level security;
alter table learning_private.weekly_quizzes enable row level security;

create function public.get_weekly_quiz(default_timezone text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  learner uuid := auth.uid();
  zone text;
  chosen_track text;
  current_week date;
  assignment learning_private.weekly_quizzes;
  snapshot jsonb;
  options_only jsonb;
begin
  if learner is null then raise exception 'Sign in to continue'; end if;
  select p.timezone, p.track into zone, chosen_track from public.profiles p where p.user_id = learner;
  zone := coalesce(zone, default_timezone);
  chosen_track := coalesce(chosen_track, 'en');
  if not learning_private.valid_timezone(zone) then raise exception 'Invalid timezone'; end if;
  current_week := date_trunc('week', now() at time zone zone)::date;

  select * into assignment from learning_private.weekly_quizzes w
    where w.user_id = learner and w.week_start = current_week;
  if not found then
    with bank as (
      select q.id, 'review'::text as group_name, q.data from learning_private.weekly_language_questions q
        where q.kind = chosen_track
      union all
      select q.id, q.kind, q.data from learning_private.questions q
        where q.published and q.kind in (chosen_track, 'gk', 'skill')
    ), shuffled as (
      select *, row_number() over (partition by group_name order by md5(current_week::text || ':' || id), id) as position
      from bank
    )
    select jsonb_agg(data order by case group_name when 'review' then 0
      when chosen_track then 1 when 'gk' then 2 else 3 end, position) into snapshot
    from shuffled where position <= case group_name when 'review' then 4 when chosen_track then 2 else 1 end;
    if coalesce(jsonb_array_length(snapshot), 0) <> 8 then raise exception 'Weekly test content is not ready'; end if;

    insert into learning_private.weekly_quizzes(user_id, week_start, questions)
      values (learner, current_week, snapshot) on conflict (user_id, week_start) do nothing;
    select * into assignment from learning_private.weekly_quizzes w
      where w.user_id = learner and w.week_start = current_week;
  end if;

  select jsonb_agg(item - 'answer' - 'explanation' order by ordinal) into options_only
    from jsonb_array_elements(assignment.questions) with ordinality as q(item, ordinal);
  return jsonb_strip_nulls(jsonb_build_object('day', current_week, 'questions', options_only, 'result', assignment.result));
end
$$;

create function public.submit_weekly_quiz(quiz_week date, picks jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  learner uuid := auth.uid();
  assignment learning_private.weekly_quizzes;
  item jsonb;
  item_id text;
  selected integer;
  correct integer;
  points integer := 0;
  explanations jsonb := '{}'::jsonb;
  graded jsonb;
begin
  if learner is null then raise exception 'Sign in to continue'; end if;
  select * into assignment from learning_private.weekly_quizzes w
    where w.user_id = learner and w.week_start = quiz_week for update;
  if not found then raise exception 'Open the weekly test again'; end if;
  if assignment.result is not null then return assignment.result; end if;
  if jsonb_typeof(picks) is distinct from 'object' then raise exception 'Choose an answer for each question'; end if;

  for item in select jsonb_array_elements(assignment.questions) loop
    item_id := item ->> 'id';
    if (picks ->> item_id) is null or (picks ->> item_id) !~ '^[0-3]$' then
      raise exception 'Choose an answer for each question';
    end if;
    selected := (picks ->> item_id)::integer;
    correct := (item ->> 'answer')::integer;
    if selected = correct then points := points + 1; end if;
    explanations := explanations || jsonb_build_object(item_id, jsonb_build_object(
      'selected', selected, 'correct', correct, 'explanation', item -> 'explanation'));
  end loop;

  graded := jsonb_build_object('day', quiz_week, 'score', points,
    'total', jsonb_array_length(assignment.questions), 'answers', explanations);
  update learning_private.weekly_quizzes w set result = graded
    where w.user_id = learner and w.week_start = quiz_week;
  return graded;
end
$$;

revoke execute on function public.get_weekly_quiz(text), public.submit_weekly_quiz(date,jsonb)
  from public, anon, authenticated;
grant execute on function public.get_weekly_quiz(text), public.submit_weekly_quiz(date,jsonb)
  to authenticated;

commit;
