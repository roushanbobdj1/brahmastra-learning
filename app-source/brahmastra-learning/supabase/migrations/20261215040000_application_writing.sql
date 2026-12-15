create table public.application_writing_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  language text not null check (language in ('en', 'hi')),
  passed_levels integer not null default 0 check (passed_levels between 0 and 50),
  last_attempt_at timestamptz,
  primary key (user_id, language)
);

alter table public.application_writing_progress enable row level security;
revoke all on public.application_writing_progress from public, anon, authenticated;
grant select (user_id, language, passed_levels) on public.application_writing_progress to authenticated;
grant select, insert, update on public.application_writing_progress to service_role;
create policy read_own_application_progress on public.application_writing_progress
  for select to authenticated using (user_id = (select auth.uid()));
