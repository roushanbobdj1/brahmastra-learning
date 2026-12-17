begin;
-- Level-specific grading: capitalization is the tested skill in proper-noun
-- exercises. Preserve the legacy practice grader and existing fill semantics.
create function learning_private.level_grade_item(solution jsonb,response jsonb)
returns boolean language sql immutable set search_path='' as $$
 select case when solution->>'type'='fill' and solution->'case_sensitive'='true'::jsonb then
  regexp_replace(trim(coalesce(response->>'value','')), '\s+', ' ', 'g') in
  (select regexp_replace(trim(x), '\s+', ' ', 'g') from jsonb_array_elements_text(solution->'variants') x)
 else learning_private.grade_item(solution,response) end
$$;
revoke all on function learning_private.level_grade_item(jsonb,jsonb) from public,anon,authenticated;
-- Case-distinct MCQ options are legitimate for capitalization questions;
-- exact identical choices remain prohibited.
create or replace function learning_private.level_question_valid(q jsonb,s jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare f text:=q->>'format'; t text:=q->>'type'; fld text; n int;
begin
 if jsonb_typeof(q) is distinct from 'object' or jsonb_typeof(s) is distinct from 'object' then return false; end if;
 if f is null or f not in (select format from learning_private.level_mix()) or t is null
 or q->>'language' is null or q->>'language' not in ('en','hi') or s->>'type' is distinct from t then return false; end if;
 if length(trim(coalesce(q->>'prompt',''))) not between 12 and 1000 then return false; end if;
 foreach fld in array array['skill','explanation','rule','rule_usage','method','common_mistake','trick'] loop
  if jsonb_typeof(q->fld) is distinct from 'string' or length(trim(q->>fld))<3 then return false; end if;
 end loop;
 if jsonb_typeof(q->'examples') is distinct from 'array' then return false; end if;
 if jsonb_array_length(q->'examples')<>2 or exists(select 1 from jsonb_array_elements(q->'examples') x where jsonb_typeof(x)<>'string' or length(trim(x#>>'{}'))<5)
 or q->'examples'->>0=q->'examples'->>1 then return false; end if;
 if f='reading' and length(trim(coalesce(q->>'passage','')))<30 then return false; end if;
 if f='arrangement' then
  if t<>'arrangement' or jsonb_typeof(q->'tiles') is distinct from 'array' or jsonb_typeof(s->'value') is distinct from 'array' then return false; end if;
  return jsonb_array_length(q->'tiles')>=3 and
   (select jsonb_agg(x order by x) from jsonb_array_elements(q->'tiles') x)=(select jsonb_agg(x order by x) from jsonb_array_elements(s->'value') x);
 elsif f='matching' then
  if t<>'matching' or jsonb_typeof(q->'left') is distinct from 'array' or jsonb_typeof(q->'right') is distinct from 'array' or jsonb_typeof(s->'value') is distinct from 'object' then return false; end if;
  n:=jsonb_array_length(q->'left');
  return n between 3 and 6 and jsonb_array_length(q->'right')=n
   and (select count(distinct x) from jsonb_array_elements_text(q->'left') x)=n
   and (select count(distinct x) from jsonb_array_elements_text(q->'right') x)=n
   and (select jsonb_agg(x order by x) from jsonb_array_elements_text(q->'left') x)=(select jsonb_agg(k order by k) from jsonb_object_keys(s->'value') k)
   and (select jsonb_agg(x order by x) from jsonb_array_elements_text(q->'right') x)=(select jsonb_agg(v order by v) from jsonb_each_text(s->'value') x(k,v));
 elsif f in ('fill','transformation','sentence_creation') then
  if t<>'fill' or (s ? 'case_sensitive' and jsonb_typeof(s->'case_sensitive') is distinct from 'boolean') then return false; end if;
  if jsonb_typeof(s->'variants') is distinct from 'array' or jsonb_typeof(s->'value') is distinct from 'string' then return false; end if;
  return jsonb_array_length(s->'variants')>0 and s->'variants' @> jsonb_build_array(s->'value')
    and not exists(select 1 from jsonb_array_elements(s->'variants') x where jsonb_typeof(x)<>'string' or length(trim(x#>>'{}'))=0)
    and not (q ? 'options');
 else
  if f='sentence_creation' or t<>'mcq' or jsonb_typeof(q->'options') is distinct from 'array' or jsonb_typeof(s->'value') is distinct from 'string' then return false; end if;
  return jsonb_array_length(q->'options')=4 and
    (select count(distinct trim(x)) from jsonb_array_elements_text(q->'options') x)=4
    and not exists(select 1 from jsonb_array_elements(q->'options') x where jsonb_typeof(x)<>'string' or length(trim(x#>>'{}'))=0)
    and q->'options' @> jsonb_build_array(s->'value');
 end if;
end$$;
create or replace function public.answer_level(attempt_id uuid,question_id text,response jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); a learning_private.level_attempts; k jsonb; q jsonb; result jsonb; correct boolean;
begin
 perform learning_private.require_level_path(learner);
 select * into a from learning_private.level_attempts where id=attempt_id and user_id=learner for update;
 if not found then raise exception 'No active level'; end if;
 if a.answers ? question_id then return a.answers->question_id; end if;
 if a.finished_at is not null then raise exception 'Attempt finished'; end if;
 k:=a.answer_key->question_id;
 if k is null or not exists(select 1 from jsonb_array_elements(a.items) i where i->>'id'=question_id) then raise exception 'Question is not assigned'; end if;
 if pg_column_size(response)>10000 then raise exception 'Answer too long'; end if;
 q:=k->'question'; correct:=coalesce(learning_private.level_grade_item(k->'solution',response),false);
 result:=jsonb_build_object('correct',correct,'solution',k#>'{solution,value}','explanation',q->'explanation',
  'rule',q->'rule','rule_usage',q->'rule_usage','method',q->'method','examples',q->'examples',
  'common_mistake',q->'common_mistake','trick',q->'trick','revision',q->'trick','note',q->'note');
 update learning_private.level_attempts set answers=answers||jsonb_build_object(question_id,result) where id=a.id;
 insert into learning_private.level_skill_stats(user_id,language,skill,seen,correct,last_feedback)
 values(learner,q->>'language',q->>'skill',1,correct::int,case when not correct then result else null end)
 on conflict(user_id,language,skill) do update set seen=level_skill_stats.seen+1,
 correct=level_skill_stats.correct+excluded.correct,last_feedback=coalesce(excluded.last_feedback,level_skill_stats.last_feedback);
 return result;
end$$;
create or replace function public.answer_level_weak_revision(revision_id uuid,response jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare learner uuid:=auth.uid(); r learning_private.level_weak_revision; q jsonb; result jsonb; good boolean;
begin
 perform learning_private.require_level_path(learner);
 select * into r from learning_private.level_weak_revision where id=revision_id and user_id=learner for update;
 if not found then raise exception 'Revision not found'; end if;
 if r.feedback is not null then return r.feedback; end if;
 if pg_column_size(response)>10000 then raise exception 'Answer too long'; end if;
 q:=r.answer_key->'question'; good:=coalesce(learning_private.level_grade_item(r.answer_key->'solution',response),false);
 result:=jsonb_build_object('correct',good,'solution',r.answer_key#>'{solution,value}','explanation',q->'explanation',
  'rule',q->'rule','rule_usage',q->'rule_usage','method',q->'method','examples',q->'examples',
  'common_mistake',q->'common_mistake','trick',q->'trick','revision',q->'trick','note',q->'note');
 update learning_private.level_weak_revision set feedback=result,finished_at=now() where id=r.id;
 update learning_private.level_skill_stats set seen=seen+1,correct=correct+good::int,
  last_feedback=case when good then last_feedback else result end where user_id=learner and language=q->>'language' and skill=q->>'skill';
 return result;
end$$;
commit;
