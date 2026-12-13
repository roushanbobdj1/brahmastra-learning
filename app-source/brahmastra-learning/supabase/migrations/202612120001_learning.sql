begin;

create schema learning_private;
revoke all on schema learning_private from public;

create table public.lessons (
  id text primary key,
  position integer not null,
  data jsonb not null,
  published boolean not null default true
);
create table public.articles (
  id text primary key,
  position integer not null,
  data jsonb not null,
  published boolean not null default true
);
create table learning_private.questions (
  id text primary key,
  kind text not null check (kind in ('en', 'hi', 'gk', 'skill')),
  data jsonb not null,
  published boolean not null default true
);
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  track text not null default 'en' check (track in ('en', 'hi')),
  goal integer not null default 15 check (goal in (10, 15, 20)),
  timezone text not null default 'Asia/Kolkata' check (length(timezone) between 1 and 100)
);
create table public.lesson_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null references public.lessons(id),
  completed_day date not null,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create table learning_private.daily_quiz (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  questions jsonb not null,
  primary key (user_id, day)
);
create table public.quiz_results (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  score integer not null check (score >= 0),
  total integer not null check (total > 0 and score <= total),
  answers jsonb not null,
  primary key (user_id, day)
);

create table public.reminders (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null,
  local_time time not null,
  weekdays smallint[] not null check (
    cardinality(weekdays) between 1 and 7 and weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
  ),
  timezone text not null,
  next_at timestamptz,
  updated_at timestamptz not null default now()
);
create index due_reminders on public.reminders(next_at) where enabled;
create table public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%' and length(endpoint) <= 2048),
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$')
);
create index push_subscriptions_owner on public.push_subscriptions(user_id);
create table learning_private.reminder_deliveries (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null references public.push_subscriptions(endpoint) on delete cascade,
  scheduled_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending','processing','sent','failed')),
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  unique(user_id, endpoint, scheduled_at)
);
create index reminder_deliveries_queue
  on learning_private.reminder_deliveries(available_at) where status in ('pending','processing');
create table learning_private.push_test_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  allowed_at timestamptz not null
);

alter table public.lessons enable row level security;
alter table public.articles enable row level security;
alter table public.profiles enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.quiz_results enable row level security;
alter table public.reminders enable row level security;
alter table public.push_subscriptions enable row level security;

revoke all on public.lessons, public.articles, public.profiles, public.lesson_progress,
  public.quiz_results, public.reminders, public.push_subscriptions from public, anon, authenticated;
grant select on public.lessons, public.articles to anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.lesson_progress, public.quiz_results, public.reminders to authenticated;
grant select(endpoint, user_id), delete on public.push_subscriptions to authenticated;
grant select, delete on public.push_subscriptions to service_role;

create policy published_lessons on public.lessons for select using (published);
create policy published_articles on public.articles for select using (published);
create policy own_profile on public.profiles for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_progress on public.lesson_progress for select to authenticated using ((select auth.uid()) = user_id);
create policy own_results on public.quiz_results for select to authenticated using ((select auth.uid()) = user_id);
create policy own_reminders on public.reminders for select to authenticated using ((select auth.uid()) = user_id);
create policy own_push_select on public.push_subscriptions for select to authenticated using ((select auth.uid()) = user_id);
create policy own_push_delete on public.push_subscriptions for delete to authenticated using ((select auth.uid()) = user_id);

create function learning_private.valid_timezone(zone text) returns boolean
language sql stable set search_path = ''
as $$ select exists(select 1 from pg_catalog.pg_timezone_names t where t.name = zone) $$;

alter table public.profiles add constraint study_timezone_valid
  check (learning_private.valid_timezone(timezone));

create function public.complete_lesson(lesson_key text, default_timezone text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  learner uuid := auth.uid();
  zone text;
begin
  if learner is null then raise exception 'Sign in to continue'; end if;
  if not exists(select 1 from public.lessons where id = lesson_key and published) then
    raise exception 'Lesson unavailable';
  end if;
  select p.timezone into zone from public.profiles p where p.user_id = learner;
  zone := coalesce(zone, default_timezone);
  if not learning_private.valid_timezone(zone) then raise exception 'Invalid timezone'; end if;
  insert into public.lesson_progress (user_id, lesson_id, completed_day)
    values (learner, lesson_key, (now() at time zone zone)::date)
    on conflict (user_id, lesson_id) do nothing;
end
$$;

create function public.get_daily_quiz(default_timezone text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  learner uuid := auth.uid();
  zone text;
  chosen_track text;
  study_day date;
  items jsonb;
  visible_items jsonb;
begin
  if learner is null then raise exception 'Sign in to continue'; end if;
  select p.timezone, p.track into zone, chosen_track from public.profiles p where p.user_id = learner;
  zone := coalesce(zone, default_timezone);
  chosen_track := coalesce(chosen_track, 'en');
  if not learning_private.valid_timezone(zone) then raise exception 'Invalid timezone'; end if;
  study_day := (now() at time zone zone)::date;
  select d.questions into items from learning_private.daily_quiz d
    where d.user_id = learner and d.day = study_day;
  if not found then
    with pool as (
      select q.kind, q.data,
        row_number() over (partition by q.kind order by q.id) - 1 as slot,
        count(*) over (partition by q.kind) as pool_size
      from learning_private.questions q
      where q.published and q.kind in (chosen_track, 'gk', 'skill')
    ), rotated as (
      select *, mod(slot - mod((study_day - date '2000-01-01')::bigint *
        case when kind = chosen_track then 3 else 1 end, pool_size) + 2 * pool_size, pool_size) as rank
      from pool
    )
    select jsonb_agg(data order by (kind = chosen_track) desc, kind, rank) into items
    from rotated where rank < case when kind = chosen_track then 3 else 1 end;
    if items is null or jsonb_array_length(items) <> 5 then raise exception 'Daily quiz content is not ready'; end if;
    insert into learning_private.daily_quiz (user_id, day, questions)
      values (learner, study_day, items) on conflict (user_id, day) do nothing;
    select d.questions into items from learning_private.daily_quiz d
      where d.user_id = learner and d.day = study_day;
  end if;
  select jsonb_agg(item - 'answer' - 'explanation' order by ordinal) into visible_items
    from jsonb_array_elements(items) with ordinality as q(item, ordinal);
  return jsonb_build_object('day', study_day, 'questions', visible_items);
end
$$;

create function public.submit_daily_quiz(quiz_day date, picks jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  learner uuid := auth.uid();
  items jsonb;
  item jsonb;
  item_id text;
  existing public.quiz_results;
  answers_json jsonb := '{}'::jsonb;
  selected integer;
  correct integer;
  points integer := 0;
begin
  if learner is null then raise exception 'Sign in to continue'; end if;
  select d.questions into items from learning_private.daily_quiz d
    where d.user_id = learner and d.day = quiz_day for update;
  if not found then raise exception 'Open the daily quiz again'; end if;
  select * into existing from public.quiz_results r where r.user_id = learner and r.day = quiz_day;
  if found then return to_jsonb(existing) - 'user_id'; end if;
  if jsonb_typeof(picks) is distinct from 'object' then raise exception 'Choose an answer for each question'; end if;
  for item in select jsonb_array_elements(items) loop
    item_id := item ->> 'id';
    if (picks ->> item_id) is null or (picks ->> item_id) !~ '^[0-3]$' then
      raise exception 'Choose an answer for each question';
    end if;
    selected := (picks ->> item_id)::integer;
    correct := (item ->> 'answer')::integer;
    if selected = correct then points := points + 1; end if;
    answers_json := answers_json || jsonb_build_object(item_id, jsonb_build_object(
      'selected', selected, 'correct', correct, 'explanation', item -> 'explanation'));
  end loop;
  insert into public.quiz_results (user_id, day, score, total, answers)
    values (learner, quiz_day, points, jsonb_array_length(items), answers_json) returning * into existing;
  return to_jsonb(existing) - 'user_id';
end
$$;

create function learning_private.next_reminder(after_at timestamptz, hour_local time, days smallint[], zone text)
returns timestamptz language sql stable set search_path = ''
as $$
  with options as (
    select ((after_at at time zone zone)::date + i + hour_local) at time zone zone as candidate,
      extract(dow from (after_at at time zone zone)::date + i)::smallint as day_id
    from generate_series(0, 7) as series(i)
  )
  select min(candidate) from options where candidate > after_at and day_id = any(days)
$$;

create function public.set_study_reminder(reminder_enabled boolean, reminder_time time, reminder_days smallint[], reminder_timezone text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  learner uuid := auth.uid();
begin
  if learner is null then raise exception 'Sign in to continue'; end if;
  if not learning_private.valid_timezone(reminder_timezone) or reminder_time >= time '24:00' then
    raise exception 'Invalid reminder time or timezone';
  end if;
  insert into public.reminders(user_id, enabled, local_time, weekdays, timezone, next_at)
    values (learner, reminder_enabled, reminder_time, reminder_days, reminder_timezone,
      case when reminder_enabled then learning_private.next_reminder(now(), reminder_time, reminder_days, reminder_timezone) end)
  on conflict (user_id) do update
    set enabled = excluded.enabled, local_time = excluded.local_time, weekdays = excluded.weekdays,
      timezone = excluded.timezone, next_at = excluded.next_at, updated_at = now();
  update learning_private.reminder_deliveries set status = 'failed'
    where user_id = learner and status = 'pending';
end
$$;

create function public.register_push_device(device_endpoint text, device_p256dh text, device_auth text)
returns void language plpgsql security definer set search_path = ''
as $$
declare learner uuid := auth.uid();
begin
  if learner is null then raise exception 'Sign in to continue'; end if;
  insert into public.push_subscriptions(endpoint, user_id, p256dh, auth)
    values (device_endpoint, learner, device_p256dh, device_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth
    where public.push_subscriptions.user_id = learner
      or (public.push_subscriptions.p256dh = excluded.p256dh and public.push_subscriptions.auth = excluded.auth);
  if not found then raise exception 'This device is linked to a different account'; end if;
  delete from learning_private.reminder_deliveries where endpoint = device_endpoint and user_id <> learner;
end
$$;

create function public.claim_push_deliveries()
returns table(delivery_id bigint, attempt integer, endpoint text, p256dh text, auth_key text)
language plpgsql security definer set search_path = ''
as $$
declare
  schedule public.reminders;
  fence timestamptz := now() - interval '5 minutes';
begin
  for schedule in select r.* from public.reminders r where r.enabled and r.next_at <= now()
    order by r.next_at limit 100 for update skip locked
  loop
    if schedule.next_at >= fence then
      insert into learning_private.reminder_deliveries(user_id, endpoint, scheduled_at)
        select s.user_id, s.endpoint, schedule.next_at from public.push_subscriptions s where s.user_id = schedule.user_id
        on conflict on constraint reminder_deliveries_user_id_endpoint_scheduled_at_key do nothing;
    end if;
    update public.reminders r
      set next_at = learning_private.next_reminder(now(), schedule.local_time, schedule.weekdays, schedule.timezone)
      where r.user_id = schedule.user_id;
  end loop;

  return query with ready as (
    select d.id from learning_private.reminder_deliveries d
    where d.status in ('pending','processing') and d.available_at <= now() and d.scheduled_at >= fence and d.attempts < 3
    order by d.available_at, d.id limit 25 for update skip locked
  ), locked as (
    update learning_private.reminder_deliveries d set status = 'processing', attempts = d.attempts + 1,
      available_at = now() + interval '90 seconds'
    from ready where d.id = ready.id returning d.*
  )
  select l.id, l.attempts, s.endpoint, s.p256dh, s.auth from locked l
  join public.push_subscriptions s on s.endpoint = l.endpoint and s.user_id = l.user_id;

  delete from learning_private.reminder_deliveries d where d.scheduled_at < now() - interval '14 days';
end
$$;

create function public.finish_push_delivery(delivery_key bigint, delivery_attempt integer, outcome text)
returns void language sql security definer set search_path = ''
as $$
  update learning_private.reminder_deliveries d
  set status = case when outcome = 'sent' then 'sent' when outcome = 'retry' and delivery_attempt < 3
      then 'pending' else 'failed' end,
    available_at = now() + interval '45 seconds'
  where d.id = delivery_key and d.attempts = delivery_attempt and d.status = 'processing';
$$;

create function public.claim_device_test(learner uuid, device_endpoint text)
returns table(endpoint text, p256dh text, auth_key text)
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists(select 1 from public.push_subscriptions s where s.user_id = learner and s.endpoint = device_endpoint) then
    return;
  end if;
  insert into learning_private.push_test_limits(user_id, allowed_at)
    values(learner, now() + interval '30 seconds')
  on conflict (user_id) do update set allowed_at = excluded.allowed_at
    where learning_private.push_test_limits.allowed_at <= now();
  if not found then return; end if;
  return query select s.endpoint, s.p256dh, s.auth from public.push_subscriptions s
    where s.user_id = learner and s.endpoint = device_endpoint;
end
$$;

revoke execute on function public.complete_lesson(text,text), public.get_daily_quiz(text),
  public.submit_daily_quiz(date,jsonb), public.set_study_reminder(boolean,time,smallint[],text),
  public.register_push_device(text,text,text), public.claim_push_deliveries(),
  public.finish_push_delivery(bigint,integer,text), public.claim_device_test(uuid,text)
  from public, anon, authenticated;
grant execute on function public.complete_lesson(text,text), public.get_daily_quiz(text),
  public.submit_daily_quiz(date,jsonb), public.set_study_reminder(boolean,time,smallint[],text),
  public.register_push_device(text,text,text) to authenticated;
grant execute on function public.claim_push_deliveries(), public.finish_push_delivery(bigint,integer,text),
  public.claim_device_test(uuid,text) to service_role;

commit;
