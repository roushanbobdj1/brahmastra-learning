begin;
-- The original authored prompts and answers stay intact in archived records.
-- The new rows use existing independently authored correct/wrong choices.
-- Every original short MCQ gets one replacement. Never fabricate distractors.
create function learning_private.valid_four_mcq(q jsonb,sol jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare opts jsonb:=q->'options'; a text; b text; c text; d text;
begin
 if jsonb_typeof(opts) is distinct from 'array' then return false; end if;
 if jsonb_array_length(opts)<>4 or sol->>'type' is distinct from 'mcq' or length(trim(coalesce(sol->>'value','')))=0 then return false; end if;
 if jsonb_typeof(opts->0) is distinct from 'string' or jsonb_typeof(opts->1) is distinct from 'string'
 or jsonb_typeof(opts->2) is distinct from 'string' or jsonb_typeof(opts->3) is distinct from 'string' then return false; end if;
 a:=lower(trim(opts->>0)); b:=lower(trim(opts->>1)); c:=lower(trim(opts->>2)); d:=lower(trim(opts->>3));
 return a<>'' and b<>'' and c<>'' and d<>'' and a<>b and a<>c and a<>d and b<>c and b<>d and c<>d
 and opts ? (sol->>'value');
end $$;
revoke all on function learning_private.valid_four_mcq(jsonb,jsonb) from public,anon,authenticated;

create function learning_private.upgrade_authored_four_mcqs(first_step integer default 1,last_step integer default 150)
returns integer language plpgsql set search_path='' as $$
declare pending_count integer; added_count integer;
begin
 if first_step not between 1 and 150 or last_step not between first_step and 150 then raise exception 'Invalid conversion range'; end if;
 perform pg_advisory_xact_lock(hashtext('authored-four-choice-bank-v4'));
 select count(*) into pending_count from learning_private.practice_bank b
 where b.step_number between first_step and last_step and b.published and b.question->>'type'='mcq' and not learning_private.valid_four_mcq(b.question,b.solution);
 if pending_count=0 then return 0; end if;
 if exists(select 1 from learning_private.practice_bank b
 where b.step_number between first_step and last_step and b.published and b.question->>'type'='mcq' and not learning_private.valid_four_mcq(b.question,b.solution)
 and (b.source !~ '^(en|hi)-[bfiam][1-5]/[1-6]$'
 or b.id !~ '^starter-[0-9]+-(en|hi)-[bfiam]-[0-9]+-[0-9]+$'
 or jsonb_typeof(b.question->'options') is distinct from 'array'
 or jsonb_array_length(b.question->'options') not between 2 and 3
 or not(b.question->'options' ? (b.solution->>'value')))) then
 raise exception 'Unsupported short MCQ; manual review required'; end if;
 with legacy as materialized (
 select b.id,b.step_number,b.language,b.source,b.question,b.solution,
 substring(b.id from '^starter-[0-9]+-(?:en|hi)-[bfiam]-([0-9]+)-')::integer curriculum_day,
 b.solution->>'value' correct,
 (select v from jsonb_array_elements_text(b.question->'options') v where v<>b.solution->>'value'
  order by md5(b.id||v) limit 1) wrong
 from learning_private.practice_bank b where b.step_number between first_step and last_step and b.published and b.question->>'type'='mcq'
 and not learning_private.valid_four_mcq(b.question,b.solution)
 ), paired as (
 select l.*,coalesce(lead(l.id) over w,first_value(l.id) over w) partner
 from legacy l window w as(partition by step_number,language,source order by id rows between unbounded preceding and unbounded following)
 ), composed as (
 select a.*,b.question partner_question,
 '1. '||a.correct||chr(10)||'2. '||b.correct right_pair,
 '1. '||a.correct||chr(10)||'2. '||b.wrong wrong_pair2,
 '1. '||a.wrong||chr(10)||'2. '||b.correct wrong_pair3,
 '1. '||a.wrong||chr(10)||'2. '||b.wrong wrong_pair4
 from paired a join legacy b on b.id=a.partner and b.id<>a.id
 where a.wrong is not null and b.wrong is not null
 )
 insert into learning_private.practice_bank(id,step_number,language,source,published,question,solution)
 select 'four-'||id,step_number,language,source,true,
 jsonb_build_object('type','mcq','language',language,'format','paired',
 'prompt',(case when language='hi' then 'दोनों प्रश्नों के सही उत्तरों की जोड़ी चुनें।' else 'Choose the pair that answers both questions correctly.' end)
 ||chr(10)||'1. '||(question->>'prompt')||chr(10)||'2. '||(partner_question->>'prompt'),
 'options',jsonb_build_array(right_pair,wrong_pair2,wrong_pair3,wrong_pair4),
 'explanation','1. '||(question->>'explanation')||chr(10)||'2. '||(partner_question->>'explanation'),
 'revision','1. '||(question->>'revision')||chr(10)||'2. '||(partner_question->>'revision'),
 'learning_note',case when language='hi' then 'पहले दोनों प्रश्न अलग-अलग हल करें। फिर वह विकल्प चुनें जिसमें दोनों उत्तर सही हों।'
 else 'Solve the two short questions separately. Then choose the option containing both correct answers.' end,
 'policy_version',2,'curriculum_day',curriculum_day,
 'skill',coalesce(nullif(question->>'skill',''),language||':'||learning_private.level_for_step(step_number)||':'||curriculum_day),
 'review_method','authored_choice_composition'),
 jsonb_build_object('type','mcq','value',right_pair) from composed;
 get diagnostics added_count=row_count;
 if added_count<>pending_count then raise exception 'Incomplete authored conversion: %/%',added_count,pending_count; end if;
 update learning_private.practice_bank b set published=false
 where b.step_number between first_step and last_step and b.published and b.question->>'type'='mcq' and not learning_private.valid_four_mcq(b.question,b.solution)
 and exists(select 1 from learning_private.practice_bank upgraded where upgraded.id='four-'||b.id
 and upgraded.published and learning_private.valid_four_mcq(upgraded.question,upgraded.solution));
 if exists(select 1 from learning_private.practice_bank b where b.step_number between first_step and last_step and b.published and b.question->>'type'='mcq'
 and not learning_private.valid_four_mcq(b.question,b.solution)) then raise exception 'Published non-four MCQ remains'; end if;
 return added_count;
end $$;
revoke all on function learning_private.upgrade_authored_four_mcqs(integer,integer) from public,anon,authenticated;
select learning_private.upgrade_authored_four_mcqs(1,15);
select learning_private.upgrade_authored_four_mcqs(16,30);
select learning_private.upgrade_authored_four_mcqs(31,45);
select learning_private.upgrade_authored_four_mcqs(46,60);
select learning_private.upgrade_authored_four_mcqs(61,75);
select learning_private.upgrade_authored_four_mcqs(76,90);
select learning_private.upgrade_authored_four_mcqs(91,105);
select learning_private.upgrade_authored_four_mcqs(106,120);
select learning_private.upgrade_authored_four_mcqs(121,135);
select learning_private.upgrade_authored_four_mcqs(136,150);

-- Protect every future publishing path (manual, AI, imports). Archived originals
-- can still be graded for historical attempts; they cannot be published as-is.
alter table learning_private.practice_bank add constraint practice_published_four_options
 check(not published or question->>'type'<>'mcq' or learning_private.valid_four_mcq(question,solution));

-- All published MCQs already have four choices; remove the old lazy composer
-- from the hot path while retaining the existing private function contract.
create or replace function learning_private.ensure_daily_four(step_key integer,lang_key text)
returns void language plpgsql volatile set search_path='' as $$ begin return; end $$;

create or replace function learning_private.refresh_practice_items(
  learner uuid, step_key integer, assigned jsonb, answered jsonb)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare item jsonb; replacement record; output jsonb := '[]'::jsonb;
  lang text; pool jsonb; assigned_solution jsonb; saved_options jsonb;
begin
  select jsonb_agg(to_jsonb(c)) into pool from (
    select * from learning_private.practice_candidates(step_key,'en')
    union all select * from learning_private.practice_candidates(step_key,'hi')
  ) c;
  for item, assigned_solution, saved_options in
    select x.value, b.solution, b.question->'options'
    from jsonb_array_elements(assigned) with ordinality x(value, position)
    left join learning_private.practice_bank b
      on x.value->>'type'='translation' and b.id=x.value->>'id'
    order by x.position
  loop
    lang := item->>'language';
    if answered ? (item->>'id') or (
      (item->>'type'<>'mcq' or (jsonb_typeof(item->'options')='array' and jsonb_array_length(item->'options')=4))
      and not learning_private.practice_translation_requires_hindi_typing(
        item || jsonb_build_object('options',saved_options), assigned_solution)
      and exists(select 1 from jsonb_array_elements(pool) c
        where c->>'id'=item->>'id' or lower(c->'question'->>'prompt')=lower(item->>'prompt'))
    ) then
      output := output || jsonb_build_array(item);
      continue;
    end if;
    select c->>'id' as id,c->'question' as question into replacement from jsonb_array_elements(pool) c
    where c->'question'->>'language'=lang
      and (item->>'type'<>'mcq' or c->'question'->>'type'='mcq')
      and not exists(select 1 from jsonb_array_elements(assigned) used
        where used->>'id'<>item->>'id' and (used->>'id'=c->>'id' or lower(used->>'prompt')=lower(c->'question'->>'prompt')))
      and not exists(select 1 from jsonb_array_elements(output) used
        where used->>'id'=c->>'id' or lower(used->>'prompt')=lower(c->'question'->>'prompt'))
    order by (c->>'id'=item->>'id') desc,(c->>'id'='four-'||(item->>'id')) desc,
      (c->'question'->>'type'=item->>'type') desc,(c->>'skill'=item->>'skill') desc,
      (c->>'curriculum_day')::integer desc,random() limit 1;
    if replacement.id is null then raise exception 'Level-safe replacement bank is incomplete'; end if;
    item := learning_private.public_item(replacement.question) || jsonb_build_object('id',replacement.id);
    foreach lang in array array['options','left','right','tiles'] loop
      if item ? lang then
        item := jsonb_set(item,array[lang],(select jsonb_agg(value order by random())
          from jsonb_array_elements(item->lang) value));
      end if;
    end loop;
    output := output || jsonb_build_array(item);
  end loop;
  return output;
end;
$$;


-- Repair live assignments in the migration itself, not only on the next retry.
-- Completed attempts and answered snapshots are never altered.
do $$
declare a record; updated_items jsonb; original_item jsonb; fixed_item jsonb; ord integer;
begin
 for a in select * from learning_private.practice_attempts p where p.finished_at is null and exists(
 select 1 from jsonb_array_elements(p.items) i where not(p.answers ? (i->>'id')) and i->>'type'='mcq'
 and coalesce(jsonb_array_length(i->'options'),0)<>4) for update loop
 updated_items:=learning_private.refresh_practice_items(a.user_id,a.step_number,a.items,a.answers);
 if jsonb_array_length(updated_items)<>a.total then raise exception 'Assignment length changed'; end if;
 for original_item,ord in select v,n::int from jsonb_array_elements(a.items) with ordinality x(v,n) loop
  fixed_item:=updated_items->(ord-1);
  if a.answers ? (original_item->>'id') and original_item is distinct from fixed_item then raise exception 'Answered snapshot changed'; end if;
  if not(a.answers ? (fixed_item->>'id')) and fixed_item->>'type'='mcq' and coalesce(jsonb_array_length(fixed_item->'options'),0)<>4 then raise exception 'Short unanswered MCQ remained'; end if;
 end loop;
 update learning_private.practice_attempts set items=updated_items where id=a.id;
 end loop;
end $$;
commit;
