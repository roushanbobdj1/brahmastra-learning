begin;
create table learning_private.practice_voice_jobs (
  id text primary key,
  text_value text not null,
  language text not null check (language in ('en','hi')),
  voice text not null check (voice in ('Kore','Puck')),
  status text not null default 'pending' check (status in ('pending','processing','done','failed')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  claimed_at timestamptz,
  error_code text
);
alter table learning_private.practice_voice_jobs enable row level security;
create index practice_voice_ready on learning_private.practice_voice_jobs(next_attempt_at,id)
  where status in ('pending','processing') and attempts<5;

create function learning_private.queue_practice_voice(item jsonb, lang text)
returns void language plpgsql security definer set search_path='' as $$
begin
  insert into learning_private.practice_voice_jobs(id,text_value,language,voice)
  select md5(jsonb_build_array(lang,v.voice,t.words)::text),t.words,lang,v.voice
  from (select distinct regexp_replace(trim(value),'\s+',' ','g') words
    from (select item->>'prompt' value union all select item->>'explanation'
      union all select jsonb_array_elements_text(case when jsonb_typeof(item->'options')='array'
        then item->'options' else '[]'::jsonb end)) parts
    where value is not null and length(trim(value)) between 1 and 3000) t
  cross join (values ('Kore'),('Puck')) v(voice)
  on conflict do nothing;
end;
$$;
revoke all on function learning_private.queue_practice_voice(jsonb,text) from public,anon,authenticated;

create function learning_private.enqueue_practice_voice()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.published then perform learning_private.queue_practice_voice(new.question,new.language); end if;
  return new;
end;
$$;
create trigger practice_voice_enqueue after insert or update of question,language,published
  on learning_private.practice_bank for each row execute function learning_private.enqueue_practice_voice();

-- Dedupe repeated bank entries before inserting the existing catalog.
insert into learning_private.practice_voice_jobs(id,text_value,language,voice)
select md5(jsonb_build_array(lang,voice,words)::text),words,lang,voice
from (select distinct b.language lang,regexp_replace(trim(parts.value),'\s+',' ','g') words
  from learning_private.practice_bank b cross join lateral
    (select b.question->>'prompt' value union all select b.question->>'explanation'
      union all select jsonb_array_elements_text(case when jsonb_typeof(b.question->'options')='array'
        then b.question->'options' else '[]'::jsonb end)) parts
  where b.published and parts.value is not null and length(trim(parts.value)) between 1 and 3000) unique_text
cross join (values ('Kore'),('Puck')) v(voice)
on conflict do nothing;

create function public.claim_practice_voice_jobs(batch_size integer)
returns table(id text,text_value text,language text,voice text)
language sql security definer set search_path='' as $$
  with picked as (
    select job.id from learning_private.practice_voice_jobs job
    where auth.role()='service_role' and job.attempts<5 and job.next_attempt_at<=now()
      and (job.status='pending' or (job.status='processing' and job.claimed_at<now()-interval '3 minutes'))
      and exists(select 1 from learning_private.course_voice_control c where c.singleton and c.paused_until<=now())
    order by job.next_attempt_at,job.id for update skip locked
    limit least(greatest(coalesce(batch_size,1),1),4)
  )
  update learning_private.practice_voice_jobs job
  set status='processing',attempts=job.attempts+1,claimed_at=now()
  from picked where job.id=picked.id
  returning job.id,job.text_value,job.language,job.voice;
$$;

create function public.finish_practice_voice_job(job_id text,succeeded boolean,failure_code text default null)
returns void language plpgsql security definer set search_path='' as $$
declare wait_seconds integer := case when failure_code ~ '^gemini_429:[0-9]{1,5}$'
  then least(greatest(split_part(failure_code,':',2)::integer,60),86400) else 0 end;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
  update learning_private.practice_voice_jobs job
  set status=case when succeeded then 'done' when wait_seconds>0 then 'pending'
    when job.attempts>=5 then 'failed' else 'pending' end,
    attempts=case when wait_seconds>0 then greatest(0,job.attempts-1) else job.attempts end,
    next_attempt_at=case when wait_seconds>0 then now()+make_interval(secs=>wait_seconds)
      else now()+make_interval(secs=>least(300,20*job.attempts)) end,
    error_code=case when succeeded then null else left(coalesce(failure_code,'unknown'),80) end
  where job.id=job_id and job.status='processing';
  if wait_seconds>0 then update learning_private.course_voice_control
    set paused_until=greatest(paused_until,now()+make_interval(secs=>wait_seconds)) where singleton; end if;
end;
$$;
revoke all on function public.claim_practice_voice_jobs(integer),
  public.finish_practice_voice_job(text,boolean,text) from public,anon,authenticated;
grant execute on function public.claim_practice_voice_jobs(integer),
  public.finish_practice_voice_job(text,boolean,text) to service_role;

select cron.schedule('brahmastra-practice-voice','*/5 * * * *',$job$
  select net.http_post(
    url := (select rtrim(decrypted_secret,'/') from vault.decrypted_secrets
      where name='brahmastra_project_url' limit 1) || '/functions/v1/practice-voice-warm',
    headers := jsonb_build_object('Content-Type','application/json','x-editorial-cron',
      (select decrypted_secret from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret' limit 1)),
    body := '{}'::jsonb, timeout_milliseconds := 120000
  ) where exists(select 1 from learning_private.course_voice_control where singleton and paused_until<=now())
    and exists(select 1 from learning_private.practice_voice_jobs where status='pending' and attempts<5 and next_attempt_at<=now())
    and exists(select 1 from vault.decrypted_secrets where name='brahmastra_project_url')
    and exists(select 1 from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret');
$job$);
commit;
