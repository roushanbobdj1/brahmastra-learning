begin;

create unique index practice_bank_prompt_per_step on learning_private.practice_bank
  (step_number,language,md5(lower(question->>'prompt')));

create table learning_private.practice_generation_runs (
  run_day date not null,
  step_number integer not null check (step_number between 1 and 150),
  attempts integer not null default 0,
  generated integer not null default 0,
  status text not null default 'pending' check (status in ('pending','working','partial','done','failed')),
  last_started timestamptz,
  last_error text,
  primary key(run_day,step_number)
);
alter table learning_private.practice_generation_runs enable row level security;

create or replace function public.reserve_practice_generation(batch_size integer default 5)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare target_day date := (now() at time zone 'Asia/Kolkata')::date; output jsonb;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required'; end if;
  if batch_size not between 1 and 5 then raise exception 'Invalid batch size'; end if;
  insert into learning_private.practice_generation_runs(run_day,step_number)
    select target_day,step from generate_series(1,150) step on conflict do nothing;
  with reserved as (
    select step_number from learning_private.practice_generation_runs
    where run_day=target_day and generated<5 and attempts<4
      and (status<>'working' or last_started<now()-interval '10 minutes')
    order by attempts,step_number for update skip locked limit batch_size
  ), updated as (
    update learning_private.practice_generation_runs r set status='working',attempts=attempts+1,last_started=now()
    from reserved where r.run_day=target_day and r.step_number=reserved.step_number
    returning r.step_number,r.generated,r.attempts
  ) select coalesce(jsonb_agg(jsonb_build_object('step',step_number,'needed',5-generated,'attempts',attempts)
    order by step_number),'[]'::jsonb) into output from updated;
  return jsonb_build_object('day',target_day,'jobs',output);
end;
$$;

create or replace function public.finish_practice_generation(day_key date, step_key integer, drafts jsonb, failure text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare item jsonb; accepted integer := 0; correct_index integer; options jsonb; prompt text;
  existing learning_private.practice_generation_runs; stable_id text;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required'; end if;
  select * into existing from learning_private.practice_generation_runs where run_day=day_key and step_number=step_key for update;
  if existing.run_day is null or existing.status<>'working' then raise exception 'No reserved generation run'; end if;
  if drafts is null then drafts := '[]'::jsonb; end if;
  if jsonb_typeof(drafts)<>'array' or jsonb_array_length(drafts)>5 then raise exception 'Invalid generation batch'; end if;
  for item in select value from jsonb_array_elements(drafts) value loop
    options := item->'options'; prompt := trim(item->>'prompt');
    if item->>'language' not in ('en','hi') or item->>'type'<>'mcq' or prompt is null or length(prompt)<20
      or length(prompt)>500 or jsonb_typeof(options)<>'array' or jsonb_array_length(options)<>4
      or jsonb_typeof(item->'answer')<>'number' or length(coalesce(item->>'explanation',''))<25
      or length(coalesce(item->>'revision',''))<10 then continue; end if;
    correct_index := (item->>'answer')::integer;
    if correct_index not between 0 and 3 or
      (select count(distinct lower(trim(value))) from jsonb_array_elements_text(options) value)<>4 then continue; end if;
    stable_id := 'gemini-' || day_key || '-' || step_key || '-' || md5(lower(prompt));
    insert into learning_private.practice_bank(id,step_number,language,question,solution,source)
      values(stable_id,step_key,item->>'language',
        jsonb_build_object('type','mcq','language',item->>'language','prompt',prompt,'options',options,
          'explanation',item->>'explanation','revision',item->>'revision'),
        jsonb_build_object('type','mcq','value',options->correct_index),'gemini')
      on conflict do nothing;
    if found then accepted := accepted+1; end if;
  end loop;
  update learning_private.practice_generation_runs set generated=least(5,generated+accepted),
    status=case when generated+accepted>=5 then 'done' when attempts>=4 then 'failed' else 'partial' end,
    last_error=left(failure,300) where run_day=day_key and step_number=step_key;
  return (select jsonb_build_object('generated',generated,'status',status,'attempts',attempts)
    from learning_private.practice_generation_runs where run_day=day_key and step_number=step_key);
end;
$$;

create or replace function public.admin_practice_coverage()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from learning_private.content_admins where user_id=auth.uid()) then
    raise exception 'Admin access required'; end if;
  return jsonb_build_object(
    'cells',(select coalesce(jsonb_agg(jsonb_build_object('step',s.step,'language',lang.code,
      'total',(select count(*) from learning_private.practice_bank b
        where b.step_number=s.step and b.language=lang.code and b.published)) order by s.step,lang.code),'[]'::jsonb)
      from generate_series(1,150) s(step) cross join (values ('en'),('hi')) lang(code)),
    'today',(select jsonb_build_object('done',count(*) filter(where status='done'),
      'generated',coalesce(sum(generated),0),'failed',count(*) filter(where status='failed'))
      from learning_private.practice_generation_runs where run_day=(now() at time zone 'Asia/Kolkata')::date));
end;
$$;

create or replace function public.admin_practice_questions(step_key integer, lang_key text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from learning_private.content_admins where user_id=auth.uid()) then
    raise exception 'Admin access required'; end if;
  if step_key not between 1 and 150 or lang_key not in ('en','hi') then raise exception 'Invalid step or language'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'question',question,
    'answer',solution->'value','source',source) order by id),'[]'::jsonb)
    from learning_private.practice_bank where step_number=step_key and language=lang_key and published);
end;
$$;

create or replace function public.admin_save_practice_question(step_key integer, lang_key text,
  question_data jsonb, answer_index integer, question_id text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare options jsonb := question_data->'options'; saved_id text;
begin
  if not exists(select 1 from learning_private.content_admins where user_id=auth.uid()) then
    raise exception 'Admin access required'; end if;
  if step_key not between 1 and 150 or lang_key not in ('en','hi') or question_data->>'type'<>'mcq'
    or length(trim(coalesce(question_data->>'prompt',''))) < 20
    or length(trim(coalesce(question_data->>'explanation',''))) < 25
    or length(trim(coalesce(question_data->>'revision',''))) < 10
    or jsonb_typeof(options)<>'array' or jsonb_array_length(options)<>4
    or answer_index not between 0 and 3 or
    (select count(distinct lower(trim(value))) from jsonb_array_elements_text(options) value)<>4
    then raise exception 'Invalid question'; end if;
  saved_id := coalesce(question_id,'manual-' || gen_random_uuid());
  if question_id is not null and not exists(select 1 from learning_private.practice_bank
    where id=question_id and step_number=step_key and language=lang_key and source='manual')
    then raise exception 'Only manually authored questions can be edited here'; end if;
  insert into learning_private.practice_bank(id,step_number,language,question,solution,source)
    values(saved_id,step_key,lang_key,
      question_data || jsonb_build_object('language',lang_key),
      jsonb_build_object('type','mcq','value',options->answer_index),'manual')
    on conflict (id) do update set question=excluded.question,solution=excluded.solution;
  return saved_id;
end;
$$;

revoke all on function public.reserve_practice_generation(integer),
  public.finish_practice_generation(date,integer,jsonb,text),public.admin_practice_coverage(),
  public.admin_practice_questions(integer,text),public.admin_save_practice_question(integer,text,jsonb,integer,text)
  from public,anon,authenticated;
grant execute on function public.reserve_practice_generation(integer),
  public.finish_practice_generation(date,integer,jsonb,text) to service_role;
grant execute on function public.admin_practice_coverage(),public.admin_practice_questions(integer,text),
  public.admin_save_practice_question(integer,text,jsonb,integer,text) to authenticated;
commit;
