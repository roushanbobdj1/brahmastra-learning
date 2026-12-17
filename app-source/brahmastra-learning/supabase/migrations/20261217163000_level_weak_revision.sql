begin;
create table learning_private.level_weak_revision (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 question_id text not null,
 item jsonb not null,
 answer_key jsonb not null,
 feedback jsonb,
 created_at timestamptz not null default now(),
 finished_at timestamptz
);
create unique index level_weak_active on learning_private.level_weak_revision(user_id) where finished_at is null;
create index level_weak_history on learning_private.level_weak_revision(user_id,question_id,created_at desc);
alter table learning_private.level_weak_revision enable row level security;
revoke all on learning_private.level_weak_revision from public,anon,authenticated;

-- Automatic topic selection, separate from the 20-question progression test.
-- Optional practice cannot award or remove a level.
create function public.begin_level_weak_revision()
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); r learning_private.level_weak_revision; b record; current_n int;
begin
 perform learning_private.require_level_path(learner);
 perform learning_private.ensure_level_progress(learner);
 select * into r from learning_private.level_weak_revision where user_id=learner and finished_at is null;
 if r.id is null then
  select current_level into current_n from learning_private.level_progress where user_id=learner;
  select bank.id,bank.question,bank.solution into b
  from learning_private.level_skill_stats st join learning_private.level_question_bank bank
   on bank.language=st.language and bank.question->>'skill'=st.skill
  join learning_private.level_questions a on a.question_id=bank.id
  join learning_private.level_catalog c on c.level_number=a.level_number
  where st.user_id=learner and st.correct*100<st.seen*80 and bank.reviewed and c.ready
   and c.level_number<=current_n
   and st.language in (select lang from (values('en'),('hi')) l(lang) join public.learning_plans p on p.user_id=learner and p.language in ('both',l.lang))
  order by exists(select 1 from learning_private.level_weak_revision old where old.user_id=learner and old.question_id=bank.id),
   (st.seen-st.correct) desc,abs(c.level_number-current_n),random() limit 1;
  if not found then return null; end if;
  insert into learning_private.level_weak_revision(user_id,question_id,item,answer_key)
  values(learner,b.id,learning_private.level_public_item(learning_private.daily_shuffle(b.question,b.solution,null))||jsonb_build_object('id',b.id),
   jsonb_build_object('question',b.question,'solution',b.solution)) returning * into r;
 end if;
 return jsonb_build_object('id',r.id,'item',r.item,'feedback',r.feedback);
end$$;
create function public.answer_level_weak_revision(revision_id uuid,response jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); r learning_private.level_weak_revision; q jsonb; result jsonb; good boolean;
begin
 perform learning_private.require_level_path(learner);
 select * into r from learning_private.level_weak_revision where id=revision_id and user_id=learner for update;
 if not found then raise exception 'Revision not found'; end if;
 if r.feedback is not null then return r.feedback; end if;
 if pg_column_size(response)>10000 then raise exception 'Answer too long'; end if;
 q:=r.answer_key->'question'; good:=coalesce(learning_private.grade_item(r.answer_key->'solution',response),false);
 result:=jsonb_build_object('correct',good,'solution',r.answer_key#>'{solution,value}','explanation',q->'explanation',
  'rule',q->'rule','rule_usage',q->'rule_usage','method',q->'method','examples',q->'examples',
  'common_mistake',q->'common_mistake','trick',q->'trick','revision',q->'trick');
 update learning_private.level_weak_revision set feedback=result,finished_at=now() where id=r.id;
 update learning_private.level_skill_stats set seen=seen+1,correct=correct+good::int,
  last_feedback=case when good then last_feedback else result end where user_id=learner and language=q->>'language' and skill=q->>'skill';
 return result;
end$$;
revoke all on function public.begin_level_weak_revision(),public.answer_level_weak_revision(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.begin_level_weak_revision(),public.answer_level_weak_revision(uuid,jsonb) to authenticated;
commit;
