begin;

create function public.editorial_overview()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare summary jsonb; logs jsonb; preferences jsonb;
begin
  perform learning_private.require_editor();
  select jsonb_build_object('drafts', count(*) filter (where stage='draft'),
    'published',(select count(*) from (
      select id from public.lessons where published union all select id from public.articles where published
      union all select id from learning_private.questions where published union all select id from learning_private.weekly_language_questions
    ) live),
    'questions',(select count(*) from (
      select id from learning_private.questions where published union all select id from learning_private.weekly_language_questions
    ) live_questions)) into summary
    from learning_private.editorial_entries;
  select coalesce(jsonb_agg(to_jsonb(r) order by started_at desc),'[]') into logs
    from (select * from learning_private.generation_runs order by started_at desc limit 12) r;
  select to_jsonb(s)-'id' into preferences from learning_private.generation_settings s;
  return summary || jsonb_build_object('runs',logs,'settings',preferences,'coverage',(
    select coalesce(jsonb_agg(to_jsonb(c) order by kind, topic),'[]') from (
      select data->>'kind' as kind, coalesce(data->>'topic', data->>'category','General practice') as topic, count(*) as total
      from (select data from learning_private.questions where published
        union all select data from learning_private.weekly_language_questions) live_questions group by 1,2
    ) c
  ));
end;
$$;

create function public.editorial_settings(active boolean, local_time time, amounts jsonb, publish_language boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare category text; total integer:=0;
begin
  perform learning_private.require_editor();
  if active is null or local_time is null or local_time>time '23:50' or publish_language is null
    or jsonb_typeof(amounts) is distinct from 'object' then raise exception 'Check generation settings'; end if;
  foreach category in array array['en','hi','gk','current'] loop
    if coalesce(amounts->>category,'') !~ '^([0-9]|1[0-2])$' then raise exception 'Each count must be 0 to 12'; end if;
    total:=total+(amounts->>category)::int;
  end loop;
  if total>24 or (total=0 and active) then raise exception 'Set 1 to 24 questions per day for an active schedule'; end if;
  update learning_private.generation_settings set enabled=active,run_time=local_time,counts=amounts,auto_language=publish_language;
end;
$$;

create function public.reserve_editorial_run(run_scope text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  local_now timestamp:=now() at time zone 'Asia/Kolkata';
  run learning_private.generation_runs; settings learning_private.generation_settings; recent jsonb; coverage jsonb;
begin
  if run_scope is null or run_scope not in ('manual','scheduled') then raise exception 'Invalid scope'; end if;
  select * into settings from learning_private.generation_settings for update;
  update learning_private.generation_runs set status='failed',finished_at=now()
    where status='running' and started_at<now()-interval '5 minutes';
  if exists(select 1 from learning_private.generation_runs where status='running') then return null; end if;
  if run_scope='scheduled' and (not settings.enabled or local_now::time<settings.run_time) then return null; end if;
  if run_scope='manual' and (select count(*) from learning_private.generation_runs where day=local_now::date and scope='manual')>=5
    then return null; end if;
  insert into learning_private.generation_runs(scope) values(run_scope) on conflict do nothing returning * into run;
  if not found then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('kind',q.data->>'kind','prompt',q.data->>'prompt')),'[]') into recent
    from (select data from learning_private.editorial_entries where type='question' and stage<>'archived'
      order by changed_at desc limit 100) q;
  select coalesce(jsonb_agg(to_jsonb(c)),'[]') into coverage from (
    select case when data->>'category'='Current affairs' then 'current' else data->>'kind' end as kind,
      lower(data->>'topic') as topic, count(*) as total
    from learning_private.editorial_entries where type='question' and stage<>'archived' group by 1,2
  ) c;
  return jsonb_build_object('id',run.id,'day',run.day,'settings',to_jsonb(settings),'recent',recent,'coverage',coverage);
end;
$$;

create function public.finish_editorial_run(run_id uuid, candidates jsonb, succeeded boolean)
returns integer language plpgsql security definer set search_path = ''
as $$
declare run learning_private.generation_runs; entry jsonb; body jsonb; entry_type text; entry_stage text; entry_id text;
  written integer:=0; allow_automatic boolean; fingerprint text;
begin
  select * into run from learning_private.generation_runs where id=run_id for update;
  if not found then raise exception 'Unknown generation run'; end if;
  if run.status<>'running' then return run.count; end if;
  if succeeded and (jsonb_typeof(candidates) is distinct from 'array' or jsonb_array_length(candidates)>24 or pg_column_size(candidates)>400000)
    then raise exception 'Invalid draft batch'; end if;
  select auto_language into allow_automatic from learning_private.generation_settings;
  if succeeded then
    perform pg_catalog.pg_advisory_xact_lock(584912);
    for entry in select jsonb_array_elements(candidates) loop
      entry_type:=entry->>'type'; body:=entry->'data'; entry_id:=gen_random_uuid()::text;
      begin
        perform learning_private.validate_content(entry_type,body);
        if entry_type='question' then
          fingerprint:=regexp_replace(lower(body->>'prompt'),'[[:punct:][:space:]]','','g');
          if exists(
            select 1 from learning_private.editorial_entries e where e.type='question' and e.stage<>'archived'
              and e.data->>'kind'=body->>'kind' and regexp_replace(lower(e.data->>'prompt'),'[[:punct:][:space:]]','','g')=fingerprint
          ) then continue; end if;
        end if;
      exception when raise_exception or invalid_datetime_format or datetime_field_overflow or invalid_text_representation then continue;
      end;
      body:=(body-'verified'-'verifiedAt')||jsonb_build_object('id',entry_id);
      entry_stage:=case when run.scope='scheduled' and allow_automatic and entry_type='question'
        and body->>'kind' in ('en','hi') then 'published' else 'draft' end;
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

revoke execute on function public.editorial_overview(),public.editorial_settings(boolean,time,jsonb,boolean),
  public.reserve_editorial_run(text),public.finish_editorial_run(uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.editorial_overview(),public.editorial_settings(boolean,time,jsonb,boolean) to authenticated;
grant execute on function public.reserve_editorial_run(text),public.finish_editorial_run(uuid,jsonb,boolean) to service_role;
commit;
