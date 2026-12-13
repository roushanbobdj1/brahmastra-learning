begin;

update learning_private.generation_settings set auto_language=true where id=true;

create function public.admin_users(page_no integer default 0, query_text text default '')
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare answer jsonb;
begin
  perform learning_private.require_editor();
  if page_no is null or page_no not between 0 and 10000 or query_text is null or length(query_text)>100 then
    raise exception 'Invalid user search';
  end if;
  with matching as (
    select u.id,u.email,u.created_at,u.last_sign_in_at,
      (a.user_id is not null) as administrator,p.track,p.goal,p.timezone,
      coalesce(l.lessons,0) as lessons,coalesce(q.quizzes,0) as quizzes
    from auth.users u
    left join learning_private.content_admins a on a.user_id=u.id
    left join public.profiles p on p.user_id=u.id
    left join lateral (select count(*) lessons from public.lesson_progress lp where lp.user_id=u.id) l on true
    left join lateral (select count(*) quizzes from public.quiz_results qr where qr.user_id=u.id) q on true
    where u.email is not null and position(lower(query_text) in lower(u.email)) > 0
  ), page as (
    select * from matching order by created_at desc,id limit 20 offset page_no*20
  )
  select jsonb_build_object('total',(select count(*) from matching),'admins',(select count(*) from matching where administrator),
    'users',coalesce(jsonb_agg(to_jsonb(page) order by created_at desc,id),'[]'::jsonb)) into answer from page;
  return answer;
end;
$$;
revoke execute on function public.admin_users(integer,text) from public, anon, authenticated;
grant execute on function public.admin_users(integer,text) to authenticated;

create or replace function public.finish_editorial_run(run_id uuid, candidates jsonb, succeeded boolean)
returns integer language plpgsql security definer set search_path = ''
as $$
declare run learning_private.generation_runs; entry jsonb; body jsonb; entry_type text; entry_stage text; entry_id text;
  written integer:=0; allow_automatic boolean; fingerprint text;
begin
  select * into run from learning_private.generation_runs where id=run_id for update;
  if not found then raise exception 'Unknown generation run'; end if;
  if run.status<>'running' then return run.count; end if;
  if succeeded and (jsonb_typeof(candidates) is distinct from 'array' or jsonb_array_length(candidates)>24 or pg_column_size(candidates)>400000)
    then raise exception 'Invalid generation batch'; end if;
  select auto_language into allow_automatic from learning_private.generation_settings;
  if succeeded then
    perform pg_catalog.pg_advisory_xact_lock(584912);
    for entry in select jsonb_array_elements(candidates) loop
      entry_type:=entry->>'type'; body:=entry->'data'; entry_id:=gen_random_uuid()::text;
      begin
        perform learning_private.validate_content(entry_type,body);
        if entry_type='question' then
          fingerprint:=regexp_replace(lower(body->>'prompt'),'[[:punct:][:space:]]','','g');
          if exists (select 1 from learning_private.editorial_entries e where e.type='question' and e.stage<>'archived'
            and e.data->>'kind'=body->>'kind'
            and regexp_replace(lower(e.data->>'prompt'),'[[:punct:][:space:]]','','g')=fingerprint) then continue; end if;
        end if;
      exception when raise_exception or invalid_datetime_format or datetime_field_overflow or invalid_text_representation then continue;
      end;
      body:=(body-'verified'-'verifiedAt')||jsonb_build_object('id',entry_id);
      entry_stage:=case when run.scope='scheduled' and allow_automatic and entry_type='question'
        and (body->>'category' is distinct from 'Current affairs' or
          (coalesce(body->>'source','') like 'https://%' and body->>'eventDate' is not null))
        then 'published' else 'draft' end;
      if entry_stage='published' and body->>'category'='Current affairs' then
        body:=body||jsonb_build_object('sourceCheckedAt',(now() at time zone 'Asia/Kolkata')::date);
      end if;
      insert into learning_private.editorial_entries(id,type,stage,data,origin) values(entry_id,entry_type,entry_stage,body,'gemini');
      insert into learning_private.editorial_versions(id,revision,stage,data) values(entry_id,1,entry_stage,body);
      if entry_stage='published' then perform learning_private.apply_publication(entry_id,entry_type,body,true); end if;
      written:=written+1;
    end loop;
  end if;
  update learning_private.generation_runs set status=case when succeeded and written>0 then 'completed' else 'failed' end,
    finished_at=now(),count=written where id=run_id;
  return written;
end;
$$;
commit;
