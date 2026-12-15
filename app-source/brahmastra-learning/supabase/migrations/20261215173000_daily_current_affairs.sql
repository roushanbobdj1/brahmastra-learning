begin;
create table learning_private.current_affairs_editions (
  day date primary key, status text not null default 'working' check (status in ('working','ready','failed')),
  claim_id uuid not null default gen_random_uuid(), attempts integer not null default 1,
  claimed_at timestamptz not null default now(), published_at timestamptz,
  questions jsonb, error_code text
);
create table learning_private.current_affairs_answers (
  user_id uuid not null references auth.users(id) on delete cascade, day date not null,
  question_id integer not null check (question_id between 1 and 10),
  selected integer not null check (selected between 0 and 3), answered_at timestamptz not null default now(),
  primary key(user_id,day,question_id), foreign key(day) references learning_private.current_affairs_editions(day)
);
alter table learning_private.current_affairs_editions enable row level security;
alter table learning_private.current_affairs_answers enable row level security;

create function public.claim_current_affairs()
returns jsonb language plpgsql security definer set search_path='' as $$
declare target date:=learning_private.common_today(); row_data learning_private.current_affairs_editions%rowtype;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required'; end if;
  perform pg_advisory_xact_lock(hashtext('current-affairs'),target - date '2000-01-01');
  select * into row_data from learning_private.current_affairs_editions where day=target;
  if found and (row_data.status='ready' or row_data.attempts>=6 or
    (row_data.status='working' and row_data.claimed_at>now()-interval '4 minutes')) then
    return jsonb_build_object('claimed',false,'day',target,'status',row_data.status);
  end if;
  insert into learning_private.current_affairs_editions(day) values(target)
  on conflict(day) do update set status='working',claim_id=gen_random_uuid(),
    attempts=current_affairs_editions.attempts+1,claimed_at=now(),error_code=null
  returning * into row_data;
  return jsonb_build_object('claimed',true,'day',target,'claimId',row_data.claim_id,
    'recentQuestions',coalesce((select jsonb_agg(q.value->'en'->>'question')
      from learning_private.current_affairs_editions e, jsonb_array_elements(e.questions) q(value)
      where e.day between target-3 and target-1 and e.status='ready'),'[]'::jsonb));
end $$;

create function public.finish_current_affairs(claim_id uuid, published_questions jsonb, failure_code text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare row_data learning_private.current_affairs_editions%rowtype;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required'; end if;
  select * into row_data from learning_private.current_affairs_editions where current_affairs_editions.claim_id=finish_current_affairs.claim_id for update;
  if not found or row_data.status <> 'working' then return false; end if;
  if published_questions is not null then
    if jsonb_typeof(published_questions)<>'array' or jsonb_array_length(published_questions)<>10
      or exists(select 1 from jsonb_array_elements(published_questions) q where
        (q->>'id')::integer not between 1 and 10 or jsonb_array_length(q->'en'->'options')<>4
        or jsonb_array_length(q->'hi'->'options')<>4 or (q->>'answer')::integer not between 0 and 3
        or left(q->>'sourceUrl',8)<>'https://')
      or (select count(distinct (q->>'id')::integer) from jsonb_array_elements(published_questions) q)<>10
      or (select count(distinct q->>'sourceUrl') from jsonb_array_elements(published_questions) q)<>10
    then raise exception 'Invalid current affairs edition'; end if;
    update learning_private.current_affairs_editions set status='ready',questions=published_questions,published_at=now(),error_code=null where day=row_data.day;
  else
    update learning_private.current_affairs_editions set status='failed',error_code=left(coalesce(failure_code,'generation_failed'),100) where day=row_data.day;
  end if;
  return true;
end $$;

create function public.get_current_affairs()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare learner uuid:=auth.uid(); today date:=learning_private.common_today(); result jsonb;
begin
  perform learning_private.require_learner(learner);
  select jsonb_build_object('day',today,'status','ready','publishedAt',e.published_at,
    'questions',(select jsonb_agg((q.value - 'answer' - 'explanationEn' - 'explanationHi') ||
      case when a.selected is null then '{}'::jsonb else jsonb_build_object('selected',a.selected,
        'answer',q.value->'answer','explanationEn',q.value->'explanationEn','explanationHi',q.value->'explanationHi') end order by (q.value->>'id')::integer)
      from jsonb_array_elements(e.questions) q(value)
      left join learning_private.current_affairs_answers a on a.user_id=learner and a.day=today and a.question_id=(q.value->>'id')::integer))
  into result from learning_private.current_affairs_editions e where e.day=today and e.status='ready';
  return coalesce(result,jsonb_build_object('day',today,'status','preparing','questions','[]'::jsonb));
end $$;

create function public.answer_current_affair(question_id integer, selected_option integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); today date:=learning_private.common_today(); edition learning_private.current_affairs_editions%rowtype;
begin
  perform learning_private.require_learner(learner);
  if question_id not between 1 and 10 or selected_option not between 0 and 3 then raise exception 'Invalid answer'; end if;
  select * into edition from learning_private.current_affairs_editions where day=today and status='ready';
  if not found or not exists(select 1 from jsonb_array_elements(edition.questions) q where (q->>'id')::integer=question_id) then
    raise exception 'Question unavailable'; end if;
  insert into learning_private.current_affairs_answers(user_id,day,question_id,selected)
    values(learner,today,question_id,selected_option) on conflict do nothing;
  return public.get_current_affairs();
end $$;
revoke all on function public.claim_current_affairs() from public,anon,authenticated;
revoke all on function public.finish_current_affairs(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.claim_current_affairs() to service_role;
grant execute on function public.finish_current_affairs(uuid,jsonb,text) to service_role;
revoke all on function public.get_current_affairs() from public,anon;
revoke all on function public.answer_current_affair(integer,integer) from public,anon;
grant execute on function public.get_current_affairs() to authenticated;
grant execute on function public.answer_current_affair(integer,integer) to authenticated;

alter table learning_private.gemini_key_cooldowns drop constraint gemini_key_cooldowns_role_check,
  add constraint gemini_key_cooldowns_role_check check (role in ('question','voice') or role ~ '^writing:question:gemini-[a-zA-Z0-9._-]{1,72}$');
create or replace function public.pause_gemini_key(role_key text, retry_time timestamptz)
returns void language plpgsql security definer set search_path='' as $$
begin
  if retry_time is null or role_key is null or
    (role_key not in ('question','voice') and role_key !~ '^writing:question:gemini-[a-zA-Z0-9._-]{1,72}$') then return; end if;
  insert into learning_private.gemini_key_cooldowns(role,retry_at)
  values(role_key,least(retry_time,now()+interval '1 hour'))
  on conflict(role) do update set retry_at=greatest(gemini_key_cooldowns.retry_at,excluded.retry_at);
end $$;
create or replace function public.record_gemini_call(feature_key text, model_key text, status_code integer,
  prompt_tokens integer, response_tokens integer, billed_tokens integer)
returns void language plpgsql security definer set search_path='' as $$
begin
  if feature_key not in ('practice-generator','editorial-ai','application-writing','learning-tutor','weekly-review','speaking-coach','learning-planner','current-affairs-daily')
    or model_key !~ '^gemini-[a-zA-Z0-9._-]{1,72}$' or status_code not between 0 and 599
    or least(prompt_tokens,response_tokens,billed_tokens)<0
    or greatest(prompt_tokens,response_tokens,billed_tokens)>10000000 then return; end if;
  insert into learning_private.gemini_usage values(learning_private.common_today(),feature_key,model_key,1,
    (status_code<200 or status_code>=300)::int,(status_code=429)::int,prompt_tokens,response_tokens,billed_tokens)
    on conflict(day,feature,model) do update set
      requests=gemini_usage.requests+1,errors=gemini_usage.errors+excluded.errors,
      throttled=gemini_usage.throttled+excluded.throttled,input_tokens=gemini_usage.input_tokens+excluded.input_tokens,
      output_tokens=gemini_usage.output_tokens+excluded.output_tokens,total_tokens=gemini_usage.total_tokens+excluded.total_tokens;
end $$;
select cron.schedule('brahmastra-current-affairs','*/5 * * * *',$job$
  select net.http_post(
    url := (select rtrim(decrypted_secret,'/') from vault.decrypted_secrets where name='brahmastra_project_url' limit 1) || '/functions/v1/current-affairs-daily',
    headers := jsonb_build_object('Content-Type','application/json','x-editorial-cron',
      (select decrypted_secret from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret' limit 1)),
    body := '{}'::jsonb, timeout_milliseconds := 120000
  ) where exists(select 1 from vault.decrypted_secrets where name='brahmastra_project_url')
    and exists(select 1 from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret')
    and (select count(*) from learning_private.current_affairs_editions where day=learning_private.common_today() and (status='ready' or attempts>=6))=0;
$job$);
commit;
