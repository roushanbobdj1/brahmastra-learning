begin;
-- Prefer reviewed, age-appropriate single-task items while retaining historical answers.
create or replace function learning_private.practice_candidates(step_key integer, lang_key text)
returns table(id text, question jsonb, solution jsonb, source text, curriculum_day integer, skill text)
language plpgsql stable set search_path = '' as $$
begin
  return query with positioned as (
    select b.*,
      case when b.source='fundamentals' then 0
        when b.id ~ '^starter-[0-9]+-(en|hi)-[bfiam]-[0-9]+-[0-9]+$'
          then substring(b.id from '^starter-[0-9]+-(?:en|hi)-[bfiam]-([0-9]+)-')::integer
        when b.source='curated-lexicon' then 15
        when b.question->>'policy_version' in ('2','3') and b.question->>'curriculum_day' ~ '^[0-9]{1,2}$'
          then (b.question->>'curriculum_day')::integer end as day_number
    from learning_private.practice_bank b
    where b.published and b.language=lang_key and
      (b.step_number between greatest(learning_private.step_for_level(learning_private.level_for_step(step_key)),step_key-3) and step_key
        or (step_key between 1 and 10 and b.source='fundamentals'))
  ), eligible as (
    select p.*, coalesce(nullif(p.question->>'skill',''),p.language || ':' ||
      learning_private.level_for_step(step_key) || ':' || p.day_number) as skill_key
    from positioned p
    where not (step_key=1 and lang_key='hi' and p.source<>'fundamentals' and p.question->>'policy_version' is distinct from '3')
      and not learning_private.practice_translation_requires_hindi_typing(p.question, p.solution)
      and p.day_number between 0 and learning_private.practice_day_limit(step_key)
      and (step_key>10 or (p.source<>'curated-lexicon'
        and (p.source<>'gemini' or p.question->>'reviewed'='true')
        and (step_key>2 or p.question->>'type'='mcq')))
  )
  select distinct on (md5(lower(e.question->>'prompt'))) e.id,
    e.question || jsonb_build_object('skill',e.skill_key,'curriculum_day',e.day_number),
    e.solution,e.source,e.day_number,e.skill_key
  from eligible e
  where (select count(*) from eligible good where good.question->>'policy_version'='3')<60
    or (select count(*) from eligible good where good.question->>'policy_version'='3' and good.question->>'type'='mcq')<30
    or (coalesce(e.question->>'format','')<>'paired' and e.source<>'fundamentals')
  order by md5(lower(e.question->>'prompt')),e.id;
end;
$$;

create or replace function learning_private.select_practice_items(
  learner uuid, step_key integer, lang_key text, needed integer, mcq_only boolean default false)
returns table(id text, question jsonb, solution jsonb, curriculum_day integer)
language sql volatile set search_path = '' as $$
  with candidates as materialized (
    select * from learning_private.practice_candidates(step_key,lang_key)
    where not mcq_only or question->>'type'='mcq'
  ), observations as materialized (
    select item->>'id' as item_id,md5(lower(item->>'prompt')) as fingerprint,
      coalesce(item->>'skill',b.language || ':' || learning_private.level_for_step(a.step_number) || ':' ||
        substring(b.id from '^starter-[0-9]+-(?:en|hi)-[bfiam]-([0-9]+)-')) as skill,
      a.created_at, a.answers->(item->>'id')->>'correct' as correct
    from learning_private.practice_attempts a
    cross join lateral jsonb_array_elements(a.items) item
    left join learning_private.practice_bank b on b.id=item->>'id'
    where a.user_id=learner and a.created_at>=now()-interval '14 days'
  ), skill_state as (
    select distinct on (skill) skill,
      case when avg((correct='true')::integer)>=0.8 then 'true' else 'false' end as correct
    from observations where correct is not null
    group by skill,created_at order by skill,created_at desc
  ), scored as materialized (
    select c.*,coalesce(s.correct='false',false) as weak,
      (select count(*) from observations o where o.fingerprint=md5(lower(c.question->>'prompt'))) as seen,
      random() as tie
    from candidates c left join skill_state s using(skill)
  ), review as materialized (
    select * from scored where weak
    order by case when question->>'policy_version'='3' then 0 when coalesce(question->>'format','')='paired' then 2 when source='fundamentals' then 3 else 1 end,seen,abs(curriculum_day-learning_private.practice_day_limit(step_key)),tie
    limit greatest(0,needed/5)
  ), fresh as (
    select * from scored where id not in (select id from review)
    order by weak,case when question->>'policy_version'='3' then 0 when coalesce(question->>'format','')='paired' then 2 when source='fundamentals' then 3 else 1 end,seen,abs(curriculum_day-learning_private.practice_day_limit(step_key)),tie
    limit greatest(0,needed-(select count(*) from review))
  )
  select id,question,solution,curriculum_day from review
  union all select id,question,solution,curriculum_day from fresh;
$$;

-- Inventory counts only new-quality questions, so legacy paired rows no longer suppress replacement generation.
create or replace function public.claim_smart_practice()
returns jsonb language plpgsql security definer set search_path='' as $$
declare d date:=learning_private.common_today(); settings learning_private.smart_practice_settings%rowtype;
 remaining integer; chosen record; job learning_private.smart_practice_jobs%rowtype;
begin
 if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
 select * into settings from learning_private.smart_practice_settings where id for update;
 if not settings.enabled then return null; end if;
 update learning_private.smart_practice_jobs set status='failed',finished_at=now(),error_code='expired_claim'
 where status='working' and started_at<now()-interval '5 minutes';
 update learning_private.smart_practice_jobs set status=case when review_attempts>=3 then 'failed' else 'pending_review' end, review_after=now()+interval '1 minute',error_code='expired_review'
 where status='reviewing' and review_after<now()-interval '5 minutes';
 update learning_private.smart_practice_jobs set status='failed',drafts=null,finished_at=now(),error_code='review_expired' where status='pending_review' and day<d-1;
 -- One worker at a time; no parallel generation/review stampede.
 if exists(select 1 from learning_private.smart_practice_jobs where status in ('working','reviewing')) then return null; end if;
 select * into job from learning_private.smart_practice_jobs where status='pending_review' and review_after<=now() and review_attempts<3 order by review_after limit 1 for update;
 if found then
  update learning_private.smart_practice_jobs set status='reviewing',review_attempts=review_attempts+1,review_after=now() where id=job.id returning * into job;
  return jsonb_build_object('phase','review','id',job.id,'day',job.day,'step',job.step,'language',job.language,'needed',job.requested,'minimumMcq',job.minimum_mcq,'dayLimit',learning_private.practice_day_limit(job.step),'level',learning_private.level_for_step(job.step),'drafts',job.drafts,'examples',(select coalesce(jsonb_agg(q.prompt),'[]'::jsonb) from (select question->>'prompt' prompt from learning_private.practice_candidates(job.step,job.language) limit 32) q));
 end if;
 if exists(select 1 from learning_private.smart_practice_jobs where status='pending_review') then return null; end if;
 select settings.daily_budget-coalesce(sum(requested),0) into remaining
 from learning_private.smart_practice_jobs where day=d;
 if remaining<=0 then return null; end if;
 with active as (
   select p.current_step,lp.language,count(*)::int learners
   from learning_private.practice_progress p join public.learning_plans lp on lp.user_id=p.user_id
   where p.placed and p.current_step<=150 and (p.updated_at>=now()-interval '14 days'
     or exists(select 1 from learning_private.practice_attempts a where a.user_id=p.user_id and a.created_at>=now()-interval '14 days'))
   group by p.current_step,lp.language
 ), cells as (
   select s.step,l.lang,sum(a.learners)::int learners
   from active a cross join lateral (values(a.current_step),(least(150,a.current_step+1))) s(step)
   cross join (values('en'),('hi')) l(lang)
   where (a.language=l.lang or a.language='both') 
   group by s.step,l.lang
 ), inventory as (
   select c.*, counts.total,counts.mcq
   from cells c cross join lateral (
     select count(distinct learning_private.question_fingerprint(question->>'prompt')) filter (where question->>'policy_version'='3')::int total,
       count(distinct learning_private.question_fingerprint(question->>'prompt')) filter(where question->>'policy_version'='3' and question->>'type'='mcq')::int mcq
     from learning_private.practice_candidates(c.step,c.lang)
   ) counts
   where not exists(select 1 from learning_private.smart_practice_jobs j
     where j.day=d and j.step=c.step and j.language=c.lang and j.started_at>now()-interval '30 minutes')
   and (select count(*) from learning_private.smart_practice_jobs j where j.day=d and j.step=c.step and j.language=c.lang)<3
 )
 select * into chosen from inventory where total<settings.target or mcq<30
 order by (total<60) desc,(mcq<30) desc,learners desc,total,step,lang limit 1;
 if not found then return null; end if;
 insert into learning_private.smart_practice_jobs(day,step,language,requested,minimum_mcq)
 values(d,chosen.step,chosen.lang,least(10,remaining,greatest(settings.target-chosen.total,30-chosen.mcq)),
  least(10,remaining,greatest(0,30-chosen.mcq))) returning * into job;
 return jsonb_build_object('phase','generate','id',job.id,'day',d,'step',job.step,'language',job.language,'needed',job.requested,
 'minimumMcq',job.minimum_mcq,'dayLimit',learning_private.practice_day_limit(job.step),'level',learning_private.level_for_step(job.step),
 'examples',(select coalesce(jsonb_agg(q.prompt),'[]'::jsonb) from (
   select question->>'prompt' prompt from learning_private.practice_candidates(job.step,job.language) limit 32) q));
end $$;

-- Repeat content limits at the trusted persistence boundary.
create or replace function public.finish_smart_practice(job_key uuid, drafts jsonb, failure_code text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare job learning_private.smart_practice_jobs%rowtype; item jsonb; q jsonb; sol jsonb;
 typ text; prompt text; opts jsonb; answer_idx integer; answer_text text; n integer; saved_count integer:=0; day_no integer;
begin
 if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
 select * into job from learning_private.smart_practice_jobs where id=job_key for update;
 if not found or job.status<>'reviewing' then return jsonb_build_object('accepted',0,'status','not_claimed'); end if;
 if jsonb_typeof(drafts) is distinct from 'array' or jsonb_array_length(drafts)>job.requested then raise exception 'Invalid draft batch'; end if;
 perform pg_advisory_xact_lock(584912);
 for item in select value from jsonb_array_elements(drafts) loop
   if not (job.drafts @> jsonb_build_array(item)) then continue; end if;
   typ:=item->>'type'; prompt:=trim(item->>'prompt');
   if coalesce(item->>'language','')<>job.language or coalesce(item->>'curriculum_day','') !~ '^[0-9]{1,2}$'
      or coalesce(typ,'') not in ('mcq','fill','meaning','translation','arrangement','matching')
      or (job.step<=2 and typ<>'mcq')
      or coalesce(length(prompt),0) not between 25 and 260 or length(coalesce(item->>'skill','')) not between 3 and 120
      or length(coalesce(item->>'explanation','')) not between 45 and 300
      or length(coalesce(item->>'revision','')) not between 10 and 180
      or length(coalesce(item->>'learning_note','')) not between 20 and 240
      or position(chr(10) in prompt)>0 or position(chr(13) in prompt)>0
      or prompt ~* 'choose the pair|दोनों प्रश्नों के सही उत्तरों की जोड़ी'
      or (job.language='hi' and (prompt !~ '[ऀ-ॿ]' or prompt ~* '(^|[^a-z])(kaunsa|kya|chuno|swar|vyanjan|sahi|bolo)([^a-z]|$)'))
      or (job.step<=10 and prompt ~* 'alphabet|capital letter|lowercase letter|letter [A-Z]|vowel|consonant|अक्षर पहचान|स्वर कौन|व्यंजन कौन') then continue; end if;
   day_no:=(item->>'curriculum_day')::integer;
   if day_no not between 1 and learning_private.practice_day_limit(job.step)
      or learning_private.known_question(prompt) then continue; end if;
   q:=jsonb_build_object('type',typ,'language',job.language,'prompt',prompt,'skill',item->>'skill',
     'curriculum_day',day_no,'policy_version',3,'learning_note',item->>'learning_note','explanation',item->>'explanation','revision',item->>'revision',
     'reviewed',true,'review_method','independent_ai_v3');
   if typ in ('mcq','fill','meaning','translation') then
     opts:=item->'options';
     if jsonb_typeof(opts) is distinct from 'array' then continue; end if;
     if jsonb_array_length(opts)<>4 or coalesce(item->>'answer','') !~ '^[0-3]$' then continue; end if;
     if exists(select 1 from jsonb_array_elements(opts) v where jsonb_typeof(v)<>'string' or length(trim(v#>>'{}')) not between 1 and 300)
        or (select count(distinct lower(trim(v))) from jsonb_array_elements_text(opts) v)<>4 then continue; end if;
     answer_idx:=(item->>'answer')::integer; answer_text:=opts->>answer_idx;
     q:=q||jsonb_build_object('options',opts);
     sol:=jsonb_build_object('type',typ,'value',answer_text,'variants',jsonb_build_array(answer_text));
     if learning_private.practice_translation_requires_hindi_typing(q,sol) then continue; end if;
   elsif typ='arrangement' then
     opts:=item->'sequence';
     if jsonb_typeof(opts) is distinct from 'array' then continue; end if;
     if jsonb_array_length(opts) not between 3 and 12 or exists(select 1 from jsonb_array_elements(opts) v
       where jsonb_typeof(v)<>'string' or length(trim(v#>>'{}')) not between 1 and 100) then continue; end if;
     q:=q||jsonb_build_object('tiles',opts); sol:=jsonb_build_object('type',typ,'value',opts);
   else
     opts:=item->'pairs';
     if jsonb_typeof(opts) is distinct from 'array' then continue; end if;
     n:=jsonb_array_length(opts);
     if n not between 3 and 5 or exists(select 1 from jsonb_array_elements(opts) v
       where jsonb_typeof(v->'left') is distinct from 'string' or jsonb_typeof(v->'right') is distinct from 'string'
       or length(trim(v->>'left')) not between 1 and 100 or length(trim(v->>'right')) not between 1 and 100)
       or (select count(distinct lower(trim(v->>'left'))) from jsonb_array_elements(opts) v)<>n
       or (select count(distinct lower(trim(v->>'right'))) from jsonb_array_elements(opts) v)<>n then continue; end if;
     q:=q||jsonb_build_object('left',(select jsonb_agg(v->>'left') from jsonb_array_elements(opts) v),
        'right',(select jsonb_agg(v->>'right') from jsonb_array_elements(opts) v));
     sol:=jsonb_build_object('type',typ,'value',(select jsonb_object_agg(v->>'left',v->>'right') from jsonb_array_elements(opts) v));
   end if;
   insert into learning_private.practice_bank(id,step_number,language,question,solution,source)
   values('smart-'||job.id||'-'||md5(prompt),job.step,job.language,q,sol,'gemini') on conflict do nothing;
   if found then saved_count:=saved_count+1; end if;
 end loop;
 update learning_private.smart_practice_jobs j set accepted=saved_count,
 status=case when saved_count=j.requested then 'done' when saved_count>0 then 'partial' else 'failed' end,
 finished_at=now(),drafts=null,error_code=left(failure_code,120) where id=job.id;
 return jsonb_build_object('accepted',saved_count);
end $$;

commit;
