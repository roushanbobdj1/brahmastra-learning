begin;

alter table learning_private.generation_runs drop constraint if exists generation_runs_scope_check;
alter table learning_private.generation_runs add constraint generation_runs_scope_check check (scope in ('scheduled','manual','refill'));
create unique index one_current_refill on learning_private.generation_runs(day) where scope='refill';

create or replace function public.reserve_editorial_run(run_scope text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  local_now timestamp:=now() at time zone 'Asia/Kolkata';
  run learning_private.generation_runs; settings learning_private.generation_settings; recent jsonb; coverage jsonb;
begin
  if run_scope is null or run_scope not in ('manual','scheduled','refill') then raise exception 'Invalid scope'; end if;
  select * into settings from learning_private.generation_settings for update;
  update learning_private.generation_runs set status='failed',finished_at=now()
    where status='running' and started_at<now()-interval '5 minutes';
  if exists(select 1 from learning_private.generation_runs where status='running') then return null; end if;
  if run_scope in ('scheduled','refill') and (not settings.enabled or local_now::time<settings.run_time) then return null; end if;
  if run_scope='refill' and coalesce((settings.counts->>'current')::int,0)=0 then return null; end if;
  if run_scope='manual' and (select count(*) from learning_private.generation_runs where day=local_now::date and scope='manual')>=5
    then return null; end if;
  insert into learning_private.generation_runs(scope) values(run_scope) on conflict do nothing returning * into run;
  if not found then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('kind',q.data->>'kind','prompt',q.data->>'prompt')),'[]') into recent
    from (select data from learning_private.editorial_entries where type='question' and stage<>'archived'
      order by changed_at desc limit 100) q;
  select coalesce(jsonb_agg(to_jsonb(c)),'[]') into coverage from (
    select case when data->>'category'='Current affairs' then 'current' else data->>'kind' end as kind,
      lower(data->>'topic') as topic, coalesce(data->>'level','General') as level, count(*) as total
    from learning_private.editorial_entries where type='question' and stage='published' group by 1,2,3
  ) c;
  return jsonb_build_object('id',run.id,'day',run.day,'settings',to_jsonb(settings),'recent',recent,'coverage',coverage);
end;
$$;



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
      entry_stage:=case when run.scope in ('scheduled','refill') and allow_automatic and entry_type='question'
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


-- A second daily attempt is permitted only when no sourced current-affairs question was published.
select cron.schedule('brahmastra-current-refill','*/30 * * * *',$job$
  select net.http_post(
    url := (select rtrim(decrypted_secret,'/') from vault.decrypted_secrets where name='brahmastra_project_url' limit 1) || '/functions/v1/editorial-ai',
    headers := jsonb_build_object('Content-Type','application/json','x-editorial-cron',
      (select decrypted_secret from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret' limit 1)),
    body := '{"refill":true,"category":"current"}'::jsonb, timeout_milliseconds := 60000
  )
  where exists (select 1 from learning_private.generation_settings s
    where s.enabled and s.auto_language and coalesce((s.counts->>'current')::int,0)>0
      and now() at time zone 'Asia/Kolkata' >= (now() at time zone 'Asia/Kolkata')::date + s.run_time + interval '30 minutes')
    and not exists (select 1 from learning_private.editorial_entries e
      where e.type='question' and e.stage='published' and e.data->>'category'='Current affairs'
        and e.data->>'sourceCheckedAt'=(now() at time zone 'Asia/Kolkata')::date::text)
    and not exists (select 1 from learning_private.generation_runs r
      where r.scope='refill' and r.day=(now() at time zone 'Asia/Kolkata')::date);
$job$);

commit;
