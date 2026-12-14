create table public.course_day_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  module_id text not null check (module_id ~ '^(en|hi)-[bfiam][1-5]$'),
  completed_days integer not null check (completed_days between 0 and 6),
  updated_at timestamptz not null default now(),
  primary key (user_id, module_id)
);

create function public.keep_course_progress_max()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.completed_days := greatest(old.completed_days, new.completed_days);
  new.updated_at := now();
  return new;
end;
$$;

create trigger course_progress_max before update on public.course_day_progress
for each row execute function public.keep_course_progress_max();

alter table public.course_day_progress enable row level security;
create policy "Learner reads own course progress" on public.course_day_progress
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Learner inserts own course progress" on public.course_day_progress
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Learner updates own course progress" on public.course_day_progress
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select, insert, update on public.course_day_progress to authenticated;

create table public.course_plan_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  module_id text not null check (module_id ~ '^(en|hi)-[bfiam][1-5]$'),
  duration integer not null check (duration in (10, 30)),
  entry_level integer not null check (entry_level between 0 and 4),
  course_length integer not null check (course_length in (30, 60, 90)),
  updated_at timestamptz not null default now()
);

alter table public.course_plan_preferences enable row level security;
create policy "Learner reads own course plan" on public.course_plan_preferences
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Learner inserts own course plan" on public.course_plan_preferences
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Learner updates own course plan" on public.course_plan_preferences
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select, insert, update on public.course_plan_preferences to authenticated;
