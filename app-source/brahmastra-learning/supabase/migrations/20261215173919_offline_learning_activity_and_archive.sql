-- Offline practice is self-reported, separate from official progress and rankings.
create table public.offline_learning_activity (
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id uuid not null,
  kind text not null check(kind in ('words','grammar','game','quiz_revision','news_revision','knowledge')),
  label text not null check(char_length(label) between 1 and 160),
  score integer not null check(score>=0),
  total integer not null check(total between 1 and 100 and score<=total),
  completed_at timestamptz not null,
  synced_at timestamptz not null default now(),
  primary key(user_id,activity_id)
);
alter table public.offline_learning_activity enable row level security;
revoke all on public.offline_learning_activity from public,anon,authenticated;
grant select,insert on public.offline_learning_activity to authenticated;
create policy offline_activity_read_own on public.offline_learning_activity for select to authenticated
  using ((select auth.uid())=user_id);
create policy offline_activity_insert_own on public.offline_learning_activity for insert to authenticated
  with check ((select auth.uid())=user_id and exists(select 1 from public.learning_plans p where p.user_id=(select auth.uid())));
create index offline_learning_activity_recent_idx on public.offline_learning_activity(user_id,completed_at desc);

-- Yesterday and earlier only. Never disclose today's competitive answer key.
create function public.offline_news_archive()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare learner uuid:=auth.uid(); today date:=learning_private.common_today();
begin
  perform learning_private.require_learner(learner);
  return coalesce((select jsonb_agg(jsonb_build_object('day',e.day,'questions',e.questions) order by e.day desc)
    from learning_private.current_affairs_editions e
    where e.status='ready' and e.day between today-7 and today-1),'[]'::jsonb);
end $$;
revoke all on function public.offline_news_archive() from public,anon;
grant execute on function public.offline_news_archive() to authenticated;
