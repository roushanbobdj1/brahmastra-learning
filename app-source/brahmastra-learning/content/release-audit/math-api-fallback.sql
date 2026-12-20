-- Quota-controlled API recipe snapshots. Existing rounds keep their exact engine version.
alter table public.math_rounds add column api_recipes jsonb not null default '[]'::jsonb
 check (jsonb_typeof(api_recipes)='array' and jsonb_array_length(api_recipes)<=20);
alter table public.math_rounds add column ai_requested_at timestamptz;
create index math_rounds_api_requested on public.math_rounds(ai_requested_at,user_id) where ai_requested_at is not null;
create function public.math_reserve_api_fallback(p_user uuid,p_id uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(456790);
 if (select count(*) from public.math_rounds where ai_requested_at>clock_timestamp()-interval '24 hours')>=20
 or exists(select 1 from public.math_rounds where user_id=p_user and ai_requested_at>clock_timestamp()-interval '1 hour')
 then return false; end if;
 update public.math_rounds set ai_requested_at=clock_timestamp() where id=p_id and user_id=p_user and engine_version=3 and mode<>'daily' and finished_at is null and ai_requested_at is null;
 return found;
end; $$;
revoke all on function public.math_reserve_api_fallback(uuid,uuid) from public,anon,authenticated;
grant execute on function public.math_reserve_api_fallback(uuid,uuid) to service_role;
