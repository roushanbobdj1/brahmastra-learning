begin;
-- Authored recognition questions have exactly one correct letter.
with letters as (
 select b.id,b.question,b.solution->>'value' answer,
 case when b.language='hi' then 'अ आ इ ई उ ऊ ऋ ए ऐ ओ औ क ख ग घ ङ च छ ज झ ञ ट ठ ड ढ ण त थ द ध न प फ ब भ म य र ल व श ष स ह'
 when b.solution->>'value'~'^[A-Z]$' then 'A B C D E F G H I J K L M N O P Q R S T U V W X Y Z'
 else 'a b c d e f g h i j k l m n o p q r s t u v w x y z' end pool
 from learning_private.practice_bank b where b.source='fundamentals' and b.question->>'type'='mcq'
 and b.id ~ '^basic-(en-(find|lower|upper)|hi-find)-'
), extras as (
 select l.id,(select jsonb_agg(to_jsonb(v) order by md5(l.id||v)) from
 (select v from unnest(string_to_array(l.pool,' ')) v where v<>l.answer and not(l.question->'options' ? v)
 order by md5(l.id||v) limit greatest(0,4-jsonb_array_length(l.question->'options'))) x) extra from letters l
)
update learning_private.practice_bank b set question=jsonb_set(b.question,'{options}',b.question->'options'||e.extra)
from extras e where b.id=e.id and e.extra is not null and jsonb_array_length(b.question->'options')<4;
update learning_private.practice_bank
set question=jsonb_set(jsonb_set(question,'{options}','["स्वर","व्यंजन","मात्रा","विराम चिह्न"]'::jsonb),
 '{prompt}',to_jsonb(replace(question->>'prompt','स्वर है या व्यंजन?','किस श्रेणी में आता है?')))
where source='fundamentals' and id like 'basic-hi-kind-%' and solution->>'value' in ('स्वर','व्यंजन');

-- Legacy authored MCQs are preserved; combine two independent, same-lesson
-- questions to get four genuine alternatives with precisely one right pair.
create function learning_private.ensure_daily_four(step_key integer,lang_key text)
returns void language plpgsql volatile set search_path='' as $$
begin
 if step_key not between 1 and 150 or lang_key not in ('en','hi') then return; end if;
 perform pg_advisory_xact_lock(hashtext('daily-four:'||step_key||':'||lang_key));
 if (select count(*) from learning_private.practice_candidates(step_key,lang_key) c
   where c.question->>'type'='mcq' and jsonb_array_length(c.question->'options')=4)>=80 then return; end if;
 with eligible as materialized (
 select c.id,c.question,c.solution,c.source,c.curriculum_day,c.skill,
 c.solution->>'value' correct,
 (select value from jsonb_array_elements_text(c.question->'options') value
  where value<>c.solution->>'value' order by md5(c.id||value) limit 1) wrong
 from learning_private.practice_candidates(step_key,lang_key) c
 where c.question->>'type'='mcq' and jsonb_typeof(c.question->'options')='array'
 and jsonb_array_length(c.question->'options') between 2 and 3
 and c.source ~ '^(en|hi)-[bfiam][1-5]/[1-6]$'
 and length(c.question->>'prompt')<=350 and length(c.solution->>'value')<=200
 and c.question->'options' ? (c.solution->>'value')
 ), pairs as (
 select a.*,coalesce(lead(id) over w,first_value(id) over w) partner_id
 from eligible a window w as(partition by source order by id rows between unbounded preceding and unbounded following)
 ), combined as (
 select a.*,b.question bq,b.curriculum_day bd,
 '1. '||a.correct||chr(10)||'2. '||b.correct correct_pair,
 '1. '||a.correct||chr(10)||'2. '||b.wrong pair2,
 '1. '||a.wrong||chr(10)||'2. '||b.correct pair3,
 '1. '||a.wrong||chr(10)||'2. '||b.wrong pair4
 from pairs a join eligible b on b.id=a.partner_id and a.id<>b.id
 where a.wrong is not null and b.wrong is not null and a.correct<>a.wrong and b.correct<>b.wrong
 )
 insert into learning_private.practice_bank(id,step_number,language,question,solution,source)
 select 'daily4-'||step_key||'-'||md5(id||':'||partner_id),step_key,lang_key,
 jsonb_build_object('type','mcq','language',lang_key,'prompt',
 (case when lang_key='hi' then 'दोनों प्रश्नों के सही उत्तरों की जोड़ी चुनें।' else 'Choose the pair that answers both questions correctly.' end)
 ||chr(10)||'1. '||(question->>'prompt')||chr(10)||'2. '||(bq->>'prompt'),
 'options',jsonb_build_array(correct_pair,pair2,pair3,pair4),
 'explanation','1. '||(question->>'explanation')||chr(10)||'2. '||(bq->>'explanation'),
 'revision','1. '||(question->>'revision')||chr(10)||'2. '||(bq->>'revision'),
 'learning_note',case when lang_key='hi' then 'पहले प्रश्न 1 और 2 को अलग-अलग हल करें। फिर वह जोड़ी चुनें जिसमें दोनों उत्तर सही हों।'
 else 'Solve questions 1 and 2 separately. Then choose the combination in which both answers are correct.' end,
 'skill',skill,'curriculum_day',greatest(1,curriculum_day,bd),'policy_version',2,'reviewed',true,
 'format','paired','review_method','authored_choice_composition'),
 jsonb_build_object('type','mcq','value',correct_pair),'manual'
 from combined on conflict(id) do nothing;
end $$;

create function learning_private.daily_practice_pick(learner uuid,step_key integer,lang_key text,needed integer,previous jsonb default '[]')
returns table(id text,question jsonb,solution jsonb,curriculum_day integer)
language plpgsql volatile set search_path='' as $$
begin
 if needed<=0 then return; end if;
 perform learning_private.ensure_daily_four(step_key,lang_key);
 return query
 with candidates as materialized (
 select c.* from learning_private.practice_candidates(step_key,lang_key) c
 where c.question->>'type'<>'mcq' or (
 jsonb_typeof(c.question->'options')='array' and jsonb_array_length(c.question->'options')=4
 and (select count(distinct value) from jsonb_array_elements_text(c.question->'options') value)=4
 and c.question->'options' ? (c.solution->>'value'))
 ), observations as materialized (
 select item->>'id' item_id,md5(lower(item->>'prompt')) fingerprint,item->>'skill' skill,a.created_at,
 a.answers->(item->>'id')->>'correct' correct
 from learning_private.practice_attempts a cross join lateral jsonb_array_elements(a.items) item
 where a.user_id=learner and a.created_at>=now()-interval '14 days'
 ), skill_state as (
 select distinct on(o.skill) o.skill,avg((o.correct='true')::int)<0.8 weak
 from observations o where o.correct is not null group by o.skill,o.created_at order by o.skill,o.created_at desc
 ), scored as materialized (
 select c.*,coalesce(s.weak,false) weak,
 (select count(*) from observations o where o.fingerprint=md5(lower(c.question->>'prompt'))) seen,
 exists(select 1 from jsonb_array_elements(coalesce(previous,'[]')) x where x->>'id'=c.id or lower(x->>'prompt')=lower(c.question->>'prompt')) repeated,
 random() tie
 from candidates c left join skill_state s on s.skill=c.skill
 ), review as materialized (
 select * from scored s where s.weak order by s.repeated,s.seen,abs(s.curriculum_day-learning_private.practice_day_limit(step_key)),s.tie limit greatest(0,needed/4)
 ), ranked as (
 select s.*,row_number() over(partition by s.question->>'type' order by s.repeated,s.seen,
 abs(s.curriculum_day-learning_private.practice_day_limit(step_key)),s.tie) format_rank
 from scored s where s.id not in(select r.id from review r)
 ), fresh as (
 select * from ranked r order by r.repeated,
 (r.format_rank-1)::numeric / case when r.question->>'type'='mcq' then 3 else 1 end,
 r.seen,r.tie limit greatest(0,needed-(select count(*) from review))
 )
 select r.id,r.question,r.solution,r.curriculum_day from review r
 union all select f.id,f.question,f.solution,f.curriculum_day from fresh f;
end $$;

create function learning_private.daily_shuffle(q jsonb,sol jsonb,old_item jsonb)
returns jsonb language plpgsql volatile set search_path='' as $$
declare outq jsonb:=learning_private.public_item(q); opts jsonb; field text; correct_value text:=sol->>'value';
 old_pos integer; new_pos integer; n integer; shift integer;
begin
 foreach field in array array['options','left','right','tiles'] loop
 if jsonb_typeof(q->field)='array' then
 select coalesce(jsonb_agg(value order by random()),'[]'::jsonb) into opts from jsonb_array_elements(q->field) value;
 if field='options' and jsonb_typeof(old_item->'options')='array' and correct_value is not null then
 select ord::int into old_pos from jsonb_array_elements_text(old_item->'options') with ordinality x(v,ord) where v=correct_value limit 1;
 select ord::int into new_pos from jsonb_array_elements_text(opts) with ordinality x(v,ord) where v=correct_value limit 1;
 n:=jsonb_array_length(opts);
 if old_pos=new_pos and n>1 then
 shift:=1+floor(random()*(n-1))::int;
 select jsonb_agg(value order by (ord-1+shift)%n) into opts from jsonb_array_elements(opts) with ordinality x(value,ord);
 end if;
 end if;
 outq:=jsonb_set(outq,array[field],opts);
 end if;
 end loop;
 return outq;
end $$;
revoke all on function learning_private.ensure_daily_four(integer,text),learning_private.daily_practice_pick(uuid,integer,text,integer,jsonb),
 learning_private.daily_shuffle(jsonb,jsonb,jsonb) from public,anon,authenticated;

create or replace function public.begin_practice()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare learner uuid := auth.uid(); plan public.learning_plans; state learning_private.practice_progress;
  today date; latest learning_private.practice_attempts; selected jsonb; count_en integer; count_hi integer;
  next_number integer;
begin
  perform learning_private.require_learner(learner);
  perform pg_advisory_xact_lock(hashtextextended('practice:' || learner::text,0));
  select * into plan from public.learning_plans where user_id=learner;
  perform public.practice_overview();
  select * into state from learning_private.practice_progress where user_id=learner for update;
  if not state.placed then raise exception 'Finish placement first'; end if;
  if state.current_step>150 then return public.practice_overview(); end if;
  today := (now() at time zone state.study_timezone)::date;
  if state.last_advanced>=today then return public.practice_overview(); end if;
  select * into latest from learning_private.practice_attempts where user_id=learner and step_number=state.current_step
    and (finished_at is null or (finished_at at time zone state.study_timezone)::date=today)
    order by (finished_at is null) desc,coalesce(finished_at,created_at) desc,study_day desc,attempt_number desc,id desc limit 1 for update;
  if latest.id is not null and latest.finished_at is null then return public.practice_overview(); end if;
  if latest.passed then return public.practice_overview(); end if;
  count_en := case when plan.language='both' then plan.minutes/2 when plan.language='en' then plan.minutes else 0 end;
  count_hi := plan.minutes-count_en;
  select coalesce(max(attempt_number),0)+1 into next_number
    from learning_private.practice_attempts where user_id=learner and study_day=today;
  with picked as (
    select * from learning_private.daily_practice_pick(learner,state.current_step,'en',count_en,coalesce(latest.items,'[]'))
    union all
    select * from learning_private.daily_practice_pick(learner,state.current_step,'hi',count_hi,coalesce(latest.items,'[]'))
  ), shuffled as (
    select p.question->>'language' lang,
      learning_private.daily_shuffle(p.question,p.solution,prev.item)||jsonb_build_object('id',p.id) item,
      row_number() over(partition by p.question->>'language' order by random()) rn
    from picked p left join lateral (
      select x.value item from jsonb_array_elements(coalesce(latest.items,'[]')) x(value)
       where x.value->>'id'=p.id or lower(x.value->>'prompt')=lower(p.question->>'prompt') limit 1
    ) prev on true
  ) select jsonb_agg(item order by rn,case when count_hi>count_en or (count_hi=count_en and next_number%2=0)
    then case lang when 'hi' then 0 else 1 end else case lang when 'en' then 0 else 1 end end)
    into selected from shuffled;
  if jsonb_array_length(coalesce(selected,'[]'::jsonb))<>count_en+count_hi then
    raise exception 'Level-safe practice bank is incomplete for this step'; end if;
  insert into learning_private.practice_attempts(user_id,study_day,step_number,attempt_number,items,total)
    values(learner,today,state.current_step,next_number,selected,count_en+count_hi);
  return public.practice_overview();
end;
$$;


create or replace function learning_private.public_practice_items(assigned jsonb, shuffle_key text)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(
    learning_private.public_item(x.item) ||
    case when b.id is null or (jsonb_typeof(x.item->'options')='array' and jsonb_array_length(x.item->'options')>1) then '{}'::jsonb else jsonb_build_object('options',(
      select jsonb_agg(option order by md5(shuffle_key || ':' || b.id || ':' || option),option)
      from jsonb_array_elements_text(b.question->'options') option
    )) end
    order by x.ord),'[]'::jsonb)
  from jsonb_array_elements(assigned) with ordinality x(item,ord)
  left join learning_private.practice_bank b on b.id=x.item->>'id'
    and x.item->>'type' in ('fill','meaning','translation')
    and not learning_private.practice_translation_requires_hindi_typing(b.question, b.solution)
    and b.solution->>'value' ~ '[ऀ-ॿ]'
    and jsonb_typeof(b.question->'options')='array'
    and b.question->'options' <> '[]'::jsonb;
$$;


create or replace function public.finish_smart_practice(job_key uuid, drafts jsonb, failure_code text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare job learning_private.smart_practice_jobs%rowtype; item jsonb; q jsonb; sol jsonb;
 typ text; prompt text; opts jsonb; answer_idx integer; answer_text text; n integer; accepted_count integer:=0; day_no integer;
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
      or coalesce(length(prompt),0) not between 10 and 500 or length(coalesce(item->>'skill','')) not between 3 and 120
      or length(coalesce(item->>'explanation','')) not between 25 and 1500
      or length(coalesce(item->>'revision','')) not between 10 and 600
      or (job.language='hi' and prompt !~ '[ऀ-ॿ]') then continue; end if;
   day_no:=(item->>'curriculum_day')::integer;
   if day_no not between 1 and learning_private.practice_day_limit(job.step)
      or learning_private.known_question(prompt) then continue; end if;
   q:=jsonb_build_object('type',typ,'language',job.language,'prompt',prompt,'skill',item->>'skill',
     'curriculum_day',day_no,'policy_version',2,'explanation',item->>'explanation','revision',item->>'revision',
     'reviewed',true,'review_method','independent_ai_v2');
   if length(coalesce(item->>'learning_note','')) between 15 and 600 then
     q:=q||jsonb_build_object('learning_note',item->>'learning_note'); end if;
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
   if found then accepted_count:=accepted_count+1; end if;
 end loop;
 update learning_private.smart_practice_jobs set accepted=accepted_count,
 status=case when accepted_count=requested then 'done' when accepted_count>0 then 'partial' else 'failed' end,
 finished_at=now(),drafts=null,error_code=left(failure_code,120) where id=job.id;
 return jsonb_build_object('accepted',accepted_count);
end $$;



commit;
