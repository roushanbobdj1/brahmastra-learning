begin;

-- PostgREST verifies the caller's JWT before setting auth.uid(). Keep the
-- service-only enqueue implementation and its per-learner lock unchanged.
create function public.enqueue_application_writing_authenticated(
  submission_id uuid, writing_language text, writing_level integer, writing_draft text
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  learner uuid := (select auth.uid());
begin
  if learner is null or coalesce((select auth.jwt()->>'is_anonymous')::boolean,false)
    or not exists (select 1 from auth.users where id=learner and is_anonymous is not true) then
    return jsonb_build_object('error','auth');
  end if;
  return public.enqueue_application_writing(learner,submission_id,writing_language,writing_level,writing_draft);
end;
$$;

revoke all on function public.enqueue_application_writing_authenticated(uuid,text,integer,text)
  from public,anon;
grant execute on function public.enqueue_application_writing_authenticated(uuid,text,integer,text)
  to authenticated;

commit;
