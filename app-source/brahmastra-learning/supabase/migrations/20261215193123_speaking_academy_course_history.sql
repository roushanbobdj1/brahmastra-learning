-- Keep former attempt records; extend the canonical lesson catalog and save private summaries only.
alter table learning_private.speaking_lab_attempts drop constraint speaking_lab_attempts_topic_check;
alter table learning_private.speaking_lab_attempts add constraint speaking_lab_attempts_topic_check check(topic in ('introduce','routine','greetings','numbers','family','hobbies','time','food','places','basic-check','request','directions','yesterday','shopping','transport','weather','phone','plans','appointment','foundation-check','opinion','describe-event','compare','complaint','explain-process','clarify','suggest','apology','summary','intermediate-check','interview-intro','interview-example','meeting-update','negotiate','disagree','presentation','feedback','customer','hypothesis','advanced-check','argument','interview-conflict','stakeholder','persuade','uncertainty','facilitate','interview-growth','synthesis','leadership','master-check'));
alter table learning_private.speaking_lab_attempts add column grammar_state text check(grammar_state in ('good','practice','unclear')),
 add column clarity_state text check(clarity_state in ('good','practice','unclear')),
 add column task_state text check(task_state in ('good','practice','unclear'));
create table learning_private.speaking_self_practice (
  user_id uuid not null references auth.users(id) on delete cascade,
  language text not null check(language in ('en','hi')),
  topic text not null check(topic in ('introduce','routine','greetings','numbers','family','hobbies','time','food','places','basic-check','request','directions','yesterday','shopping','transport','weather','phone','plans','appointment','foundation-check','opinion','describe-event','compare','complaint','explain-process','clarify','suggest','apology','summary','intermediate-check','interview-intro','interview-example','meeting-update','negotiate','disagree','presentation','feedback','customer','hypothesis','advanced-check','argument','interview-conflict','stakeholder','persuade','uncertainty','facilitate','interview-growth','synthesis','leadership','master-check')),
  practiced_at timestamptz not null default now(),
  primary key(user_id,language,topic)
);
alter table learning_private.speaking_self_practice enable row level security;
revoke all on learning_private.speaking_self_practice from public,anon,authenticated;

create function public.study_mark_speaking_practice(lang text,topic_key text)
returns void language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid();
begin
 perform learning_private.require_learner(learner);
 insert into learning_private.speaking_self_practice(user_id,language,topic)
 values(learner,lang,topic_key) on conflict do nothing;
end $$;
revoke all on function public.study_mark_speaking_practice(text,text) from public,anon;
grant execute on function public.study_mark_speaking_practice(text,text) to authenticated;

create function public.study_speaking_academy()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare learner uuid:=auth.uid();
begin
 perform learning_private.require_learner(learner);
 return jsonb_build_object(
  'practiced',coalesce((select jsonb_agg(jsonb_build_object('language',language,'topic',topic,'date',practiced_at) order by practiced_at desc) from learning_private.speaking_self_practice where user_id=learner),'[]'::jsonb),
  'coached',coalesce((select jsonb_agg(jsonb_build_object('language',language,'topic',topic) order by language,topic) from (select distinct language,topic from learning_private.speaking_lab_attempts where user_id=learner and coached_at is not null) a),'[]'::jsonb),
  'history',coalesce((select jsonb_agg(jsonb_build_object('language',language,'topic',topic,'date',coached_at,'grammar',grammar_state,'clarity',clarity_state,'task',task_state) order by coached_at desc) from (select * from learning_private.speaking_lab_attempts where user_id=learner and coached_at is not null order by coached_at desc limit 50) a),'[]'::jsonb),
  'used', (select count(*) from learning_private.speaking_lab_attempts where user_id=learner and created_at>now()-interval '24 hours')
 );
end $$;
revoke all on function public.study_speaking_academy() from public,anon;
grant execute on function public.study_speaking_academy() to authenticated;

create function public.finish_speaking_academy(learner uuid,attempt_key uuid,grammar text,clarity text,task text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.role()<>'service_role' then raise exception 'Service role required';end if;
 if grammar is null or clarity is null or task is null or grammar not in ('good','practice','unclear') or clarity not in ('good','practice','unclear') or task not in ('good','practice','unclear') then raise exception 'Invalid feedback state';end if;
 update learning_private.speaking_lab_attempts set coached_at=now(),grammar_state=grammar,clarity_state=clarity,task_state=task
 where id=attempt_key and user_id=learner and coached_at is null;
end $$;
revoke all on function public.finish_speaking_academy(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.finish_speaking_academy(uuid,uuid,text,text,text) to service_role;
