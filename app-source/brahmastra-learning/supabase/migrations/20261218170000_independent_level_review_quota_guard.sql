-- Production migration version: 20261218082225. Source order follows level completion migrations.
-- Independent existing-bank AI review ledger. All queues are off by default.
create table if not exists learning_private.level_quality_control (
 singleton boolean primary key default true check(singleton),
 free_tier_confirmed boolean not null default false,
 review_enabled boolean not null default false,
 master_enabled boolean not null default false,
 review_slots integer not null default 10 check(review_slots between 0 and 12),
 master_slots integer not null default 4 check(master_slots between 0 and 6)
);
insert into learning_private.level_quality_control(singleton) values(true) on conflict do nothing;
create table if not exists learning_private.level_bank_review_batches (
 id uuid primary key default gen_random_uuid(),
 level_number integer not null, language text not null check(language in ('en','hi')),
 items jsonb not null check(jsonb_typeof(items)='array' and jsonb_array_length(items) between 1 and 12),
 status text not null default 'working' check(status in ('working','retry','done','blocked')),
 started_at timestamptz not null default now(), retry_at timestamptz not null default now(),
 attempts integer not null default 1, lease uuid not null default gen_random_uuid(), error_code text
);
create table if not exists learning_private.level_bank_review_results (
 question_id text primary key references learning_private.level_question_bank(id),
 batch_id uuid not null references learning_private.level_bank_review_batches(id),
 content_hash text not null,
 outcome text not null check(outcome in ('ai_reviewed','flagged','stale')),
 reason text not null, reviewed_at timestamptz not null default now()
);
create table if not exists learning_private.level_quality_slots (
 id bigint generated always as identity primary key, kind text not null check(kind in ('review','master')),
 reserved_at timestamptz not null default now()
);
create index if not exists level_quality_slots_kind_time on learning_private.level_quality_slots(kind,reserved_at);
alter table learning_private.level_quality_control enable row level security;
alter table learning_private.level_bank_review_batches enable row level security;
alter table learning_private.level_bank_review_results enable row level security;
alter table learning_private.level_quality_slots enable row level security;
revoke all on learning_private.level_quality_control,learning_private.level_bank_review_batches,learning_private.level_bank_review_results,learning_private.level_quality_slots from public,anon,authenticated;

create or replace function public.claim_level_bank_review()
returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg learning_private.level_quality_control; b learning_private.level_bank_review_batches; lev integer; lang text; selected jsonb; context jsonb; examples jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required';end if;
 perform pg_advisory_xact_lock(hashtextextended('level-bank-review',0));
 select * into cfg from learning_private.level_quality_control where singleton;
 if not cfg.free_tier_confirmed or not cfg.review_enabled or (select count(*) from learning_private.level_quality_slots where kind='review' and reserved_at>now()-interval '24 hours')>=cfg.review_slots then return null;end if;
 update learning_private.level_bank_review_batches set status='retry',retry_at=now()+interval '5 minutes',error_code='lease_expired' where status='working' and started_at<now()-interval '10 minutes';
 if exists(select 1 from learning_private.level_bank_review_batches where status='working') then return null;end if;
 if exists(select 1 from learning_private.level_bank_review_batches where status='retry' and retry_at>now()) then return null;end if;
 select * into b from learning_private.level_bank_review_batches where status='retry' and retry_at<=now() order by retry_at,id limit 1 for update;
 if found then
   update learning_private.level_bank_review_batches set status='working',started_at=now(),attempts=attempts+1,lease=gen_random_uuid(),error_code=null where id=b.id returning * into b;
 else
   select a.level_number,a.language into lev,lang from learning_private.level_questions a join learning_private.level_question_bank q on q.id=a.question_id
   where a.level_number<=500 and q.owner_release_selected and not q.reviewed
   and not exists(select 1 from learning_private.level_bank_review_results z where z.question_id=q.id and z.content_hash=md5(q.question::text||q.solution::text))
   order by a.level_number,a.language,a.position limit 1;
   if not found then update learning_private.level_quality_control set review_enabled=false where singleton;return null;end if;
   select jsonb_agg(to_jsonb(x) order by x.position) into selected from (
   select q.id,a.position,q.question,q.solution,md5(q.question::text||q.solution::text) content_hash
   from learning_private.level_questions a join learning_private.level_question_bank q on q.id=a.question_id
   where a.level_number=lev and a.language=lang and q.owner_release_selected and not q.reviewed
   and not exists(select 1 from learning_private.level_bank_review_results z where z.question_id=q.id and z.content_hash=md5(q.question::text||q.solution::text))
   order by a.position limit 12)x;
   if selected is null then return null;end if;
   insert into learning_private.level_bank_review_batches(level_number,language,items) values(lev,lang,selected) returning * into b;
 end if;
 select curriculum into context from learning_private.level_catalog where level_number=b.level_number;
 select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into examples from (
   select q.question->>'prompt' prompt,q.semantic_key from learning_private.level_questions a join learning_private.level_question_bank q on q.id=a.question_id
   where a.language=b.language and q.reviewed and a.level_number between greatest(1,b.level_number-3) and b.level_number+3
   order by abs(a.level_number-b.level_number),a.position limit 30)x;
 insert into learning_private.level_quality_slots(kind) values('review');
 return jsonb_build_object('id',b.id,'lease',b.lease,'level',b.level_number,'language',b.language,'curriculum',context,'items',b.items,'examples',examples);
end$$;

create or replace function public.finish_level_bank_review(batch_id uuid,lease_token uuid,verdicts jsonb,failure text default null,retry_seconds integer default 900)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b learning_private.level_bank_review_batches; q learning_private.level_question_bank; item jsonb; v jsonb; matched integer; semantic text; outcome text; why text; ok boolean; accepted integer:=0; flagged integer:=0; stale integer:=0;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role required';end if;
 perform pg_advisory_xact_lock(hashtextextended('level-bank-review',0));
 select * into b from learning_private.level_bank_review_batches where id=batch_id for update;
 if not found or b.status<>'working' or b.lease is distinct from lease_token then raise exception 'Invalid review lease';end if;
 if failure is not null then
   update learning_private.level_bank_review_batches set status='retry',error_code=left(failure,100),retry_at=now()+make_interval(secs=>greatest(60,least(86400,coalesce(retry_seconds,900)))) where id=b.id;
   return jsonb_build_object('status','retry');
 end if;
 if jsonb_typeof(verdicts) is distinct from 'array' or jsonb_array_length(verdicts)<>jsonb_array_length(b.items) then raise exception 'Incomplete review';end if;
 for item in select jsonb_array_elements(b.items) loop
   select count(*),jsonb_agg(x)->0 into matched,v from jsonb_array_elements(verdicts) x where x->>'id'=item->>'id';
   if matched<>1 then raise exception 'Missing or duplicate verdict';end if;
   select * into q from learning_private.level_question_bank where id=item->>'id' for update;
   if not found then raise exception 'Question missing';end if;
   if q.reviewed or not q.owner_release_selected or md5(q.question::text||q.solution::text)<>item->>'content_hash' then
     outcome:='stale';why:='Content changed or reviewed elsewhere';stale:=stale+1;
   else
     semantic:=trim(coalesce(v->>'semanticKey',''));
     ok:=v @> '{"approved":true,"answerCorrect":true,"unambiguous":true,"formatCorrect":true,"levelAppropriate":true,"feedbackCorrect":true,"original":true,"scopeCorrect":true}'::jsonb
       and length(semantic) between 15 and 280 and learning_private.level_question_valid(q.question,q.solution);
     if ok then
       begin
         update learning_private.level_question_bank set reviewed=true,review_method='independent_ai_structural_v1',semantic_key=semantic,reviewed_at=now() where id=q.id;
         outcome:='ai_reviewed';why:='Independent AI and structural checks passed';accepted:=accepted+1;
       exception when unique_violation or check_violation then
         outcome:='flagged';why:='Duplicate or structural constraint';flagged:=flagged+1;
       end;
     else
       outcome:='flagged';why:=left(coalesce(nullif(v->>'reason',''),'One or more independent review checks failed'),400);flagged:=flagged+1;
     end if;
   end if;
   insert into learning_private.level_bank_review_results(question_id,batch_id,content_hash,outcome,reason)
   values(q.id,b.id,item->>'content_hash',outcome,why)
   on conflict(question_id) do update set batch_id=excluded.batch_id,content_hash=excluded.content_hash,outcome=excluded.outcome,reason=excluded.reason,reviewed_at=now();
 end loop;
 update learning_private.level_bank_review_batches set status='done',error_code=null where id=b.id;
 return jsonb_build_object('status','done','aiReviewed',accepted,'flagged',flagged,'stale',stale);
end$$;
revoke all on function public.claim_level_bank_review() from public,anon,authenticated;
revoke all on function public.finish_level_bank_review(uuid,uuid,jsonb,text,integer) from public,anon,authenticated;
grant execute on function public.claim_level_bank_review() to service_role;
grant execute on function public.finish_level_bank_review(uuid,uuid,jsonb,text,integer) to service_role;

-- Existing provider routing is the global quota authority. These are additional conservative rolling 24-hour caps.
create or replace function learning_private.level_quality_tick()
returns void language plpgsql security definer set search_path='' as $$
declare cfg learning_private.level_quality_control; project_url text; secret text;
begin
 perform pg_advisory_xact_lock(hashtextextended('level-quality-tick',0));
 select * into cfg from learning_private.level_quality_control where singleton;
 if not cfg.free_tier_confirmed then return;end if;
 select decrypted_secret into project_url from vault.decrypted_secrets where name='brahmastra_project_url';
 select decrypted_secret into secret from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret';
 if nullif(project_url,'') is null or nullif(secret,'') is null then return;end if;
 if cfg.review_enabled and (select count(*) from learning_private.level_quality_slots where kind='review' and reserved_at>now()-interval '24 hours')<cfg.review_slots then
   perform net.http_post(url:=rtrim(project_url,'/')||'/functions/v1/level-bank-review',headers:=jsonb_build_object('Content-Type','application/json','x-editorial-cron',secret),body:='{}'::jsonb,timeout_milliseconds:=100000);
 end if;
 if cfg.master_enabled and (select generation_enabled from learning_private.level_path_settings where singleton)
  and (select count(*) from learning_private.level_quality_slots where kind='master' and reserved_at>now()-interval '24 hours')<cfg.master_slots then
   insert into learning_private.level_quality_slots(kind) values('master');
   perform net.http_post(url:=rtrim(project_url,'/')||'/functions/v1/level-generator',headers:=jsonb_build_object('Content-Type','application/json','x-editorial-cron',secret),body:='{}'::jsonb,timeout_milliseconds:=100000);
 end if;
end$$;
revoke all on function learning_private.level_quality_tick() from public,anon,authenticated;
-- Cron starts dormant: it returns immediately unless the owner confirms free-tier billing and enables the queues.
do $$begin
 if to_regprocedure('cron.schedule(text,text,text)') is not null then
   perform cron.schedule('brahmastra-level-quality','*/20 * * * *','select learning_private.level_quality_tick()');
 end if;
end$$;

create or replace function public.admin_level_quality_report()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform learning_private.require_editor();
 return jsonb_build_object('settings',(select to_jsonb(c) from learning_private.level_quality_control c where singleton),
 'ownerDraftRelease',(select owner_draft_release from learning_private.level_path_settings where singleton),
 'generationEnabled',(select generation_enabled from learning_private.level_path_settings where singleton),
 'selected',(select count(*) from learning_private.level_question_bank where owner_release_selected),
 'selectedReviewed',(select count(*) from learning_private.level_question_bank where owner_release_selected and reviewed),
 'aiReviewed',(select count(*) from learning_private.level_bank_review_results where outcome='ai_reviewed'),
 'flagged',(select count(*) from learning_private.level_bank_review_results where outcome='flagged'),
 'reviewSlotsUsed',(select count(*) from learning_private.level_quality_slots where kind='review' and reserved_at>now()-interval '24 hours'),
 'masterSlotsUsed',(select count(*) from learning_private.level_quality_slots where kind='master' and reserved_at>now()-interval '24 hours'),
 'masterLevels',(select count(*) from learning_private.level_catalog where level_number>500),
 'masterReady',(select count(*) from learning_private.level_catalog where level_number>500 and ready),
 'latestBatch',(select jsonb_build_object('status',status,'level',level_number,'language',language,'error',error_code,'retryAt',retry_at) from learning_private.level_bank_review_batches order by started_at desc limit 1));
end$$;
revoke all on function public.admin_level_quality_report() from public,anon,authenticated;
grant execute on function public.admin_level_quality_report() to authenticated;
