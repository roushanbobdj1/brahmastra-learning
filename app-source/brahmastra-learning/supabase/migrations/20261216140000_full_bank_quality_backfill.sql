begin;
-- Continue quality replacement across every level, within the existing budget.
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
   select c.step,c.lang,sum(c.learners)::int learners from (
     select s.step,l.lang,a.learners
     from active a cross join lateral (values(a.current_step),(least(150,a.current_step+1))) s(step)
     cross join (values('en'),('hi')) l(lang)
     where a.language=l.lang or a.language='both'
     union all
     -- Review every level and language in a rotating ten-day window, even
     -- before a learner reaches it. Active demand still wins the queue.
     select s.step,l.lang,0 learners
     from generate_series(1,150) s(step) cross join (values('en'),('hi')) l(lang)
     where (s.step-1)%10=extract(doy from d)::int%10
   ) c group by c.step,c.lang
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

commit;
