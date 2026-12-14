begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lesson-voice', 'lesson-voice', false, 5242880, array['audio/wav'])
on conflict (id) do nothing;

create table learning_private.lesson_voice_claims (
  clip text primary key,
  expires_at timestamptz not null
);
alter table learning_private.lesson_voice_claims enable row level security;

create table learning_private.lesson_voice_quota (
  day date not null,
  account_key text not null,
  requests integer not null,
  primary key (day, account_key)
);
alter table learning_private.lesson_voice_quota enable row level security;

create function public.reserve_lesson_voice(clip text, learner uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  today date := learning_private.common_today();
  caller_key text := coalesce(learner::text, 'welcome');
begin
  if clip is null or clip !~ '^[0-9a-f]{64}\.wav$' then raise exception 'Invalid voice clip'; end if;
  if exists (select 1 from storage.objects where bucket_id = 'lesson-voice' and name = clip) then
    return 'cached';
  end if;

  -- Serialize new reservations across function instances. Cache reads skip this lock.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('brahmastra lesson voice reservations'));
  if exists (select 1 from storage.objects where bucket_id = 'lesson-voice' and name = clip) then
    return 'cached';
  end if;
  delete from learning_private.lesson_voice_claims where expires_at <= now();
  if exists (select 1 from learning_private.lesson_voice_claims claim where claim.clip = reserve_lesson_voice.clip) then
    return 'pending';
  end if;

  delete from learning_private.lesson_voice_quota where day < today - 7;
  if exists (select 1 from learning_private.lesson_voice_quota
      where day = today and ((account_key = 'all' and requests >= 250)
        or (account_key = caller_key and requests >= case when learner is null then 4 else 100 end))) then
    return 'limited';
  end if;

  insert into learning_private.lesson_voice_quota (day, account_key, requests)
    values (today, 'all', 1), (today, caller_key, 1)
    on conflict (day, account_key) do update set requests = lesson_voice_quota.requests + 1;
  insert into learning_private.lesson_voice_claims values (clip, now() + interval '30 seconds');
  return 'generate';
end;
$$;

revoke execute on function public.reserve_lesson_voice(text, uuid) from public, anon, authenticated;
grant execute on function public.reserve_lesson_voice(text, uuid) to service_role;

commit;
