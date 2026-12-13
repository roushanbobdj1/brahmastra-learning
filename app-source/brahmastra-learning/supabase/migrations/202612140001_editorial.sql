begin;

create table learning_private.content_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table learning_private.editorial_entries (
  id text primary key,
  type text not null check (type in ('lesson','article','question')),
  stage text not null default 'draft' check (stage in ('draft','published','archived')),
  data jsonb not null,
  origin text not null default 'manual' check (origin in ('manual','gemini','starter')),
  revision integer not null default 1,
  changed_at timestamptz not null default now()
);
create table learning_private.editorial_versions (
  id text not null references learning_private.editorial_entries(id),
  revision integer not null,
  stage text not null,
  data jsonb not null,
  changed_by uuid,
  changed_at timestamptz not null default now(),
  primary key (id, revision)
);

create table learning_private.generation_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  run_time time not null default '05:00',
  counts jsonb not null default '{"en":4,"hi":4,"gk":2,"current":2}',
  auto_language boolean not null default false
);
insert into learning_private.generation_settings default values;

create table learning_private.generation_runs (
  id uuid primary key default gen_random_uuid(),
  day date not null default ((now() at time zone 'Asia/Kolkata')::date),
  scope text not null check (scope in ('scheduled','manual')),
  status text not null default 'running' check (status in ('running','completed','failed')),
  count integer not null default 0,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create unique index one_scheduled_generation on learning_private.generation_runs(day) where scope = 'scheduled';
create index editorial_by_type on learning_private.editorial_entries(type, changed_at desc, id);

alter table learning_private.content_admins enable row level security;
alter table learning_private.editorial_entries enable row level security;
alter table learning_private.editorial_versions enable row level security;
alter table learning_private.generation_settings enable row level security;
alter table learning_private.generation_runs enable row level security;

insert into learning_private.editorial_entries(id,type,stage,data,origin)
select id,'lesson',case when published then 'published' else 'archived' end,
  data || jsonb_build_object('position',position),'starter' from public.lessons
union all
select id,'article',case when published then 'published' else 'archived' end,
  data || jsonb_build_object('position',position),'starter' from public.articles
union all
select id,'question',case when published then 'published' else 'archived' end,
  data || jsonb_build_object('mode','both','topic','General practice'),'starter' from learning_private.questions
union all
select id,'question','published',data || jsonb_build_object('mode','weekly','topic','Course review'),'starter'
  from learning_private.weekly_language_questions
on conflict (id) do nothing;

insert into learning_private.editorial_versions(id,revision,stage,data)
select id,revision,stage,data from learning_private.editorial_entries;

create function public.is_content_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists(select 1 from learning_private.content_admins where user_id = auth.uid()) $$;

create function learning_private.require_editor()
returns void language plpgsql stable set search_path = ''
as $$ begin
  if not public.is_content_admin() then raise exception 'Content admin access required' using errcode = '42501'; end if;
end $$;

create function learning_private.validate_content(entry_type text, body jsonb)
returns void language plpgsql set search_path = ''
as $$
declare option_count integer;
begin
  if jsonb_typeof(body) is distinct from 'object' or pg_column_size(body) > 48000 then
    raise exception 'Invalid content payload';
  end if;
  if entry_type = 'question' then
    if coalesce(body->>'kind','') not in ('en','hi','gk','skill')
      or coalesce(body->>'mode','') not in ('daily','weekly','both')
      or coalesce(length(btrim(body->>'prompt')),0) not between 8 and 500
      or coalesce(length(btrim(body->>'explanation')),0) not between 8 and 1000
      or coalesce(length(btrim(body->>'topic')),0) not between 2 and 80
      or jsonb_typeof(body->'options') is distinct from 'array'
      or jsonb_typeof(body->'answer') is distinct from 'number'
      or (body->>'answer') !~ '^[0-3]$' then raise exception 'Complete the question, answer, explanation and topic'; end if;
    option_count := jsonb_array_length(body->'options');
    if option_count not between 2 and 4 or (body->>'answer')::int >= option_count
      or exists(select 1 from jsonb_array_elements(body->'options') v
        where jsonb_typeof(v) <> 'string' or length(btrim(v#>>'{}')) not between 1 and 240)
      or (select count(distinct lower(btrim(v))) from jsonb_array_elements_text(body->'options') v) <> option_count
      then raise exception 'Provide 2 to 4 different choices and one correct answer'; end if;
  elsif entry_type in ('lesson','article') then
    if coalesce(length(btrim(body->>'title')),0) not between 3 and 160
      or coalesce(body->>'position','') !~ '^[0-9]{1,5}$' then raise exception 'Enter a title and display order'; end if;
    if entry_type = 'lesson' and (
      coalesce(body->>'track','') not in ('en','hi')
      or coalesce(body->>'minutes','') !~ '^([1-9]|[1-5][0-9]|60)$'
      or coalesce(length(btrim(body->>'description')),0) < 4
      or coalesce(length(btrim(body->>'explanation')),0) < 8
      or coalesce(length(btrim(body->>'prompt')),0) < 4
      or coalesce(length(btrim(body->>'model')),0) < 4
      or jsonb_typeof(body->'examples') is distinct from 'array') then raise exception 'Complete the lesson and writing practice'; end if;
    if entry_type = 'lesson' and exists(
      select 1 from jsonb_array_elements(body->'examples') row
      where case when jsonb_typeof(row) = 'array' then jsonb_array_length(row) <> 2
        or jsonb_typeof(row->0) <> 'string' or jsonb_typeof(row->1) <> 'string' else true end
      ) then raise exception 'Use pairs of lines for lesson examples'; end if;
    if entry_type = 'lesson' and body ? 'speaking' and (
      coalesce(length(btrim(body#>>'{speaking,prompt}')),0) < 4
      or coalesce(body#>>'{speaking,seconds,0}','') !~ '^[0-9]{1,3}$'
      or coalesce(body#>>'{speaking,seconds,1}','') !~ '^[0-9]{1,3}$'
      or (body#>>'{speaking,seconds,0}')::int < 1
      or (body#>>'{speaking,seconds,1}')::int < (body#>>'{speaking,seconds,0}')::int
      or jsonb_typeof(body#>'{speaking,checklist}') is distinct from 'array')
      then raise exception 'Provide a speaking prompt, timing and checklist'; end if;
    if entry_type = 'lesson' and body ? 'speaking' and (
      jsonb_array_length(body#>'{speaking,checklist}') = 0 or exists(
        select 1 from jsonb_array_elements(body#>'{speaking,checklist}') v
        where jsonb_typeof(v) <> 'string' or btrim(v#>>'{}') = ''))
      then raise exception 'Add a speaking checklist'; end if;
    if entry_type = 'article' and (coalesce(body->>'kind','') not in ('GK','Skill')
      or coalesce(length(btrim(body->>'category')),0) < 2
      or coalesce(length(btrim(body->>'summary')),0) < 4
      or jsonb_typeof(body->'paragraphs') is distinct from 'array'
      or coalesce(length(btrim(body->>'action')),0) < 4) then raise exception 'Complete the article and practice action'; end if;
    if entry_type = 'article' and (jsonb_array_length(body->'paragraphs') = 0 or exists(
      select 1 from jsonb_array_elements(body->'paragraphs') v where jsonb_typeof(v) <> 'string' or btrim(v#>>'{}') = ''))
      then raise exception 'Add at least one article paragraph'; end if;
  else raise exception 'Unknown content type';
  end if;
  if entry_type = 'question' and body->>'kind' in ('en','hi') or entry_type = 'lesson' then
    if coalesce(body->>'level','') not in ('Beginner','Foundation','Intermediate','Advanced','Master')
      then raise exception 'Choose a course level'; end if;
  end if;
  if body->>'category' = 'Current affairs' then
    if coalesce(body->>'source','') !~ '^https://[^[:space:]]+$'
      or coalesce(body->>'eventDate','') !~ '^\d{4}-\d{2}-\d{2}$'
      or (body->>'eventDate')::date > (now() at time zone 'Asia/Kolkata')::date
      then raise exception 'Current affairs need a source and a valid event date'; end if;
    if entry_type = 'question' and body->>'kind' <> 'gk' then raise exception 'Current affairs are GK questions'; end if;
    if entry_type = 'article' and body->>'kind' <> 'GK' then raise exception 'Current affairs are GK articles'; end if;
  end if;
  if entry_type = 'question' and coalesce(body->>'scheduledFor','') <> '' then
    if body->>'scheduledFor' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Enter a valid scheduled date'; end if;
    if body->>'mode' = 'both' or (body->>'mode' = 'weekly' and extract(isodow from (body->>'scheduledFor')::date) <> 1)
      then raise exception 'Schedule a daily question by date or a weekly question for Monday'; end if;
    perform (body->>'scheduledFor')::date;
  end if;
end;
$$;

create function learning_private.apply_publication(entry_id text, entry_type text, body jsonb, visible boolean)
returns void language plpgsql set search_path = ''
as $$
begin
  if entry_type = 'lesson' then
    if visible then insert into public.lessons(id,position,data) values(entry_id,(body->>'position')::int,body)
      on conflict(id) do update set position=excluded.position,data=excluded.data,published=true;
    else update public.lessons set published=false where id=entry_id; end if;
  elsif entry_type = 'article' then
    if visible then insert into public.articles(id,position,data) values(entry_id,(body->>'position')::int,body)
      on conflict(id) do update set position=excluded.position,data=excluded.data,published=true;
    else update public.articles set published=false where id=entry_id; end if;
  elsif visible then
    if body->>'mode' = 'weekly' and body->>'kind' in ('en','hi') and exists(
      select 1 from learning_private.weekly_language_questions where id=entry_id
    ) then
      update learning_private.weekly_language_questions set kind=body->>'kind',data=body where id=entry_id;
    else
      delete from learning_private.weekly_language_questions where id=entry_id;
      insert into learning_private.questions(id,kind,data) values(entry_id,body->>'kind',body)
        on conflict(id) do update set kind=excluded.kind,data=excluded.data,published=true;
    end if;
  else
    update learning_private.questions set published=false where id=entry_id;
    delete from learning_private.weekly_language_questions where id=entry_id;
  end if;
end;
$$;

create function learning_private.check_quiz_bank()
returns void language plpgsql set search_path = ''
as $$
declare quiz_mode text; question_kind text; available integer; minimum integer;
begin
  foreach quiz_mode in array array['daily','weekly'] loop
    foreach question_kind in array array['en','hi','gk','skill'] loop
      minimum:=case when question_kind in ('gk','skill') then 1 when quiz_mode='daily' then 3 else 6 end;
      select count(*) into available from (
        select q.id from learning_private.questions q
          where q.kind=question_kind and q.published and coalesce(q.data->>'mode','both') in (quiz_mode,'both')
            and q.data->>'category' is distinct from 'Current affairs'
            and coalesce(q.data->>'scheduledFor','')=''
        union all
        select q.id from learning_private.weekly_language_questions q
          where q.kind=question_kind and quiz_mode='weekly' and coalesce(q.data->>'scheduledFor','')=''
      ) as evergreen;
      if available<minimum then raise exception 'Keep at least % reusable % questions for the % quiz',minimum,question_kind,quiz_mode; end if;
    end loop;
  end loop;
end;
$$;

create function public.editorial_save(entry_id text, entry_type text, expected_revision integer, body jsonb, action text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare entry learning_private.editorial_entries; next_stage text;
begin
  perform learning_private.require_editor();
  if action is null or action not in ('draft','publish','archive') then raise exception 'Unknown editorial action'; end if;
  if entry_type='question' and action<>'draft' then perform pg_catalog.pg_advisory_xact_lock(584912); end if;
  if entry_id is not null then
    select * into entry from learning_private.editorial_entries where id=entry_id for update;
    if not found or entry.revision is distinct from expected_revision or entry.type <> entry_type then
      raise exception 'This item changed. Refresh and reopen it before saving';
    end if;
  elsif action = 'archive' then raise exception 'Save the item first'; end if;
  entry_id := coalesce(entry_id, gen_random_uuid()::text);
  next_stage := case action when 'publish' then 'published' when 'archive' then 'archived' else 'draft' end;
  body := (case when action = 'archive' then entry.data else body end) || jsonb_build_object('id',entry_id);
  if action <> 'archive' then perform learning_private.validate_content(entry_type,body); end if;
  if action = 'publish' and body->>'category' = 'Current affairs' then
    if body->'verified' is distinct from 'true'::jsonb then raise exception 'Confirm the source before publishing'; end if;
    body := body || jsonb_build_object('verifiedAt',(now() at time zone 'Asia/Kolkata')::date);
  end if;
  if action = 'publish' and entry_type = 'question' and exists (
    select 1 from learning_private.editorial_entries e where e.id <> entry_id and e.type='question'
      and e.stage <> 'archived'
      and e.data->>'kind' = body->>'kind'
      and regexp_replace(lower(e.data->>'prompt'),'[[:punct:][:space:]]','','g') =
          regexp_replace(lower(body->>'prompt'),'[[:punct:][:space:]]','','g')
  ) then raise exception 'A matching question is already in the bank'; end if;
  insert into learning_private.editorial_entries(id,type,stage,data) values(entry_id,entry_type,next_stage,body)
    on conflict (id) do update set stage=excluded.stage,data=excluded.data,
      revision=learning_private.editorial_entries.revision+1,changed_at=now()
    returning * into entry;
  insert into learning_private.editorial_versions(id,revision,stage,data,changed_by)
    values(entry.id,entry.revision,entry.stage,entry.data,auth.uid());
  if action <> 'draft' then
    perform learning_private.apply_publication(entry_id,entry_type,body,action='publish');
    if entry_type='question' then perform learning_private.check_quiz_bank(); end if;
  end if;
  return to_jsonb(entry);
end;
$$;

create function public.editorial_history(entry_id text)
returns setof jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  perform learning_private.require_editor();
  return query select to_jsonb(v) - 'changed_by' from learning_private.editorial_versions v
    where v.id=entry_id order by revision desc limit 30;
end;
$$;

create function public.editorial_list(entry_type text, stage_filter text, search_text text, page_no integer)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  perform learning_private.require_editor();
  with matching as (
    select e.* from learning_private.editorial_entries e
    where e.type=entry_type and (stage_filter='' or e.stage=stage_filter)
      and concat_ws(' ',e.data->>'title',e.data->>'prompt',e.data->>'topic',e.data->>'level',e.data->>'kind',
        e.data->>'track',e.data->>'category') ilike '%'||left(search_text,100)||'%'
  ), page as (
    select * from matching order by changed_at desc,id limit 20 offset least(greatest(page_no,0),10000)*20
  )
  select jsonb_build_object('total',(select count(*) from matching),'entries',coalesce(jsonb_agg(
    to_jsonb(p) || case when p.type='question' then jsonb_build_object('usage',jsonb_build_object(
      'daily',(select count(*) from learning_private.daily_quiz d where d.day>=current_date-30 and d.questions @> jsonb_build_array(jsonb_build_object('id',p.id))),
      'weekly',(select count(*) from learning_private.weekly_quizzes w where w.week_start>=current_date-30 and w.questions @> jsonb_build_array(jsonb_build_object('id',p.id)))
    )) else '{}'::jsonb end order by p.changed_at desc,p.id),'[]'::jsonb)) into result from page p;
  return result;
end;
$$;

create index daily_recent_questions on learning_private.daily_quiz using gin(questions jsonb_path_ops);
create index weekly_recent_questions on learning_private.weekly_quizzes using gin(questions jsonb_path_ops);
create index daily_assignment_date on learning_private.daily_quiz(day);
create index weekly_assignment_date on learning_private.weekly_quizzes(week_start);

revoke execute on function public.is_content_admin(), public.editorial_save(text,text,integer,jsonb,text),
  public.editorial_history(text), public.editorial_list(text,text,text,integer) from public,anon,authenticated;
grant execute on function public.is_content_admin(), public.editorial_save(text,text,integer,jsonb,text),
  public.editorial_history(text), public.editorial_list(text,text,text,integer) to authenticated;
commit;
