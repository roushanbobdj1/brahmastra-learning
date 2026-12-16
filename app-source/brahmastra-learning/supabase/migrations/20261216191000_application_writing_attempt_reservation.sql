begin;

create function public.reserve_application_writing_attempt(learner_id uuid, writing_language text)
returns integer
language sql
set search_path = ''
as $$
  update public.application_writing_progress
  set last_attempt_at = statement_timestamp()
  where user_id = learner_id
    and language = writing_language
    and (last_attempt_at is null or last_attempt_at < statement_timestamp() - interval '30 seconds')
  returning passed_levels;
$$;

revoke execute on function public.reserve_application_writing_attempt(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_application_writing_attempt(uuid, text) to service_role;

commit;
