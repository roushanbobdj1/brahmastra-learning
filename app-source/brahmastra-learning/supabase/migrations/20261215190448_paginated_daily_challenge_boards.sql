-- Page the two daily challenge boards independently. The study leaderboard is unchanged.
-- Preserve the previous RPC for older installed PWA versions.
create function public.get_challenge_leaderboard_page(challenge text, page_offset integer default 0, page_size integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare learner uuid:=auth.uid(); today date:=learning_private.common_today();
begin
  perform learning_private.require_learner(learner);
  if challenge is null or challenge not in ('current_affairs','daily_quiz') then raise exception 'Invalid challenge'; end if;
  if page_offset is null or page_offset<0 or page_size is null or page_size not between 0 and 50 then raise exception 'Invalid leaderboard page'; end if;
  return (
    with completed as (
      select a.user_id,p.display_name as name,a.score,a.total,
        greatest(1,ceil(extract(epoch from (a.finished_at-a.started_at))))::integer as seconds
      from learning_private.timed_challenge_attempts a join public.learning_plans p using(user_id)
      where a.kind=challenge and a.day=today and a.finished_at is not null and p.leaderboard
        and not exists(select 1 from learning_private.content_admins c where c.user_id=a.user_id)
    ), ranked as (
      select *,rank() over(order by score desc,seconds asc) as position,
        row_number() over(order by score desc,seconds asc,name,user_id) as row_index
      from completed
    ), presented as (
      select user_id,row_index,jsonb_build_object('position',position,'name',name,'score',score,'total',total,'seconds',seconds,'mine',user_id=learner) as entry
      from ranked
    )
    select jsonb_build_object(
      'day',today,'opted',coalesce((select leaderboard from public.learning_plans where user_id=learner),false),
      'top',coalesce((select jsonb_agg(entry order by row_index) from presented where row_index<=3),'[]'::jsonb),
      'entries',coalesce((select jsonb_agg(entry order by row_index) from presented where row_index>page_offset and row_index<=page_offset::bigint+page_size),'[]'::jsonb),
      'total_count',(select count(*) from presented),
      'my_entry',(select entry from presented where user_id=learner),
      'my_row',(select row_index from presented where user_id=learner))
  );
end $$;
revoke all on function public.get_challenge_leaderboard_page(text,integer,integer) from public,anon,authenticated;
grant execute on function public.get_challenge_leaderboard_page(text,integer,integer) to authenticated;
