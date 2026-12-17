-- Defense in depth: the service-role publication RPC must validate language and answer structure even if the worker is bypassed.
create or replace function learning_private.practice_track_text(value text, lang text)
returns boolean language sql immutable set search_path='' as $$
select coalesce(case when lang='hi' then value ~ '[ऀ-ॿ]' and value !~ '[A-Za-z]'
 when lang='en' then value ~ '[A-Za-z]' and value !~ '[ऀ-ॿ]' else false end,false)
$$;
create or replace function learning_private.valid_smart_practice_draft(item jsonb, lang text)
returns boolean language plpgsql immutable set search_path='' as $$
declare typ text:=item->>'type'; opts jsonb; ans text; target text:=case when lang='hi' then 'en' else 'hi' end;
 feedback text:=item->>'explanation'; n int;
begin
 if jsonb_typeof(item) is distinct from 'object' or item->>'language' is distinct from lang
 or not learning_private.practice_track_text(item->>'prompt',lang)
 or not learning_private.practice_track_text(item->>'revision',lang)
 or not learning_private.practice_track_text(item->>'learning_note',lang)
 or coalesce(feedback,'') ~* '(^|[^a-z])option[[:space:]]*([1-4a-d])([^a-z]|$)|विकल्प[[:space:]]*[1-4१-४]'
 then return false; end if;
 if typ in ('mcq','fill','meaning','translation') then
   opts:=item->'options';
   if jsonb_typeof(opts) is distinct from 'array' or coalesce(item->>'answer','') !~ '^[0-3]$' or jsonb_typeof(item->'answer') is distinct from 'number' then return false; end if;
   if jsonb_array_length(opts)<>4 or exists(select 1 from jsonb_array_elements(opts) v where jsonb_typeof(v) is distinct from 'string' or not learning_private.practice_track_text(v#>>'{}',case when typ='translation' then target else lang end))
      or (select count(distinct learning_private.question_fingerprint(v)) from jsonb_array_elements_text(opts) v)<>4 then return false; end if;
   ans:=opts->>((item->>'answer')::int);
   if typ='translation' then
     if (lang='en' and item->>'prompt' !~* '^Translate (into|to) Hindi:[[:space:]]*[^[:space:]]') or
        (lang='hi' and item->>'prompt' !~ '^अंग्रेज़ी में अनुवाद करें[:：][[:space:]]*[^[:space:]]') then return false; end if;
     feedback:=replace(feedback,ans,'');
   end if;
 elsif typ='arrangement' then
   opts:=item->'sequence';
   if jsonb_typeof(opts) is distinct from 'array' then return false; end if;
   if jsonb_array_length(opts) not between 3 and 12 or exists(select 1 from jsonb_array_elements(opts) v where jsonb_typeof(v) is distinct from 'string' or length(trim(v#>>'{}'))=0 or ((v#>>'{}') ~ '[A-Za-zऀ-ॿ]' and not learning_private.practice_track_text(v#>>'{}',lang))) then return false; end if;
 elsif typ='matching' then
   opts:=item->'pairs';
   if jsonb_typeof(opts) is distinct from 'array' then return false; end if;
   n:=jsonb_array_length(opts);
   if n not between 3 and 5 or exists(select 1 from jsonb_array_elements(opts) v where jsonb_typeof(v->'left') is distinct from 'string' or jsonb_typeof(v->'right') is distinct from 'string' or not learning_private.practice_track_text(v->>'left',lang) or not learning_private.practice_track_text(v->>'right',lang))
   or (select count(distinct learning_private.question_fingerprint(v->>'left')) from jsonb_array_elements(opts) v)<>n
   or (select count(distinct learning_private.question_fingerprint(v->>'right')) from jsonb_array_elements(opts) v)<>n then return false; end if;
 else return false; end if;
 return learning_private.practice_track_text(feedback,lang);
end $$;
revoke all on function learning_private.practice_track_text(text,text) from public, anon, authenticated;
revoke all on function learning_private.valid_smart_practice_draft(jsonb,text) from public, anon, authenticated;
CREATE OR REPLACE FUNCTION public.finish_smart_practice(job_key uuid, drafts jsonb, failure_code text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare job learning_private.smart_practice_jobs%rowtype; item jsonb; q jsonb; sol jsonb;
 typ text; prompt text; opts jsonb; answer_idx integer; answer_text text; n integer; saved_count integer:=0; day_no integer;
begin
 if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
 select * into job from learning_private.smart_practice_jobs where id=job_key for update;
 if not found or job.status<>'reviewing' then return jsonb_build_object('accepted',0,'status','not_claimed'); end if;
 if jsonb_typeof(drafts) is distinct from 'array' or jsonb_array_length(drafts)>job.requested then raise exception 'Invalid draft batch'; end if;
 perform pg_advisory_xact_lock(584912);
 for item in select value from jsonb_array_elements(drafts) loop
   if not (job.drafts @> jsonb_build_array(item)) or not learning_private.valid_smart_practice_draft(item,job.language) then continue; end if;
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
end $function$;

-- Preserve the exact answer key used when an exercise was assigned.
alter table learning_private.practice_attempts add column if not exists answer_key jsonb not null default '{}'::jsonb;
create or replace function learning_private.practice_item_matches(item jsonb, q jsonb)
returns boolean language sql immutable set search_path='' as $$
select coalesce(item->>'prompt'=q->>'prompt' and item->>'type'=q->>'type' and not exists(
 select 1 from unnest(array['options','left','right','tiles']) f
 where jsonb_typeof(item->f)='array' and (
   jsonb_typeof(q->f) is distinct from 'array' or
   (select jsonb_agg(v order by v) from jsonb_array_elements(case when jsonb_typeof(item->f)='array' then item->f else '[]'::jsonb end) v) is distinct from
   (select jsonb_agg(v order by v) from jsonb_array_elements(case when jsonb_typeof(q->f)='array' then q->f else '[]'::jsonb end) v)
 )),false)
$$;
create or replace function learning_private.practice_key_for_item(item jsonb)
returns jsonb language sql stable set search_path='' as $$
select jsonb_build_object('question',q,'solution',s) from (
 select question q,solution s,0 priority from learning_private.practice_bank where id=item->>'id'
 union all select question,solution,1 from learning_private.practice_lexicon_review_backup_20261217 where id=item->>'id'
 union all select question,solution,2 from learning_private.practice_reviewed_fix_backup_20261217 where id=item->>'id'
) candidates where learning_private.practice_item_matches(item,q) order by priority limit 1
$$;
create or replace function learning_private.capture_practice_answer_keys()
returns trigger language plpgsql set search_path='' as $$
declare item jsonb; k jsonb; id text; result jsonb:='{}'::jsonb;
begin
 for item in select value from jsonb_array_elements(new.items) loop
   id:=item->>'id';
   if id is null then continue; end if;
   k:=null;
   if tg_op='UPDATE' and old.answer_key ? id and exists(select 1 from jsonb_array_elements(old.items) x where x=item) then k:=old.answer_key->id; end if;
   if k is null then k:=learning_private.practice_key_for_item(item); end if;
   if k is not null then result:=result||jsonb_build_object(id,k); end if;
 end loop;
 new.answer_key:=result;
 return new;
end $$;
drop trigger if exists practice_capture_answer_key on learning_private.practice_attempts;
create trigger practice_capture_answer_key before insert or update of items on learning_private.practice_attempts for each row execute function learning_private.capture_practice_answer_keys();
revoke all on function learning_private.practice_item_matches(jsonb,jsonb) from public,anon,authenticated;
revoke all on function learning_private.practice_key_for_item(jsonb) from public,anon,authenticated;
revoke all on function learning_private.capture_practice_answer_keys() from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.answer_practice(attempt_id uuid, question_id text, response jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare learner uuid := auth.uid(); attempt learning_private.practice_attempts; item jsonb; key jsonb;
  result jsonb; correct boolean;
begin
  perform learning_private.require_learner(learner);
  select * into attempt from learning_private.practice_attempts where id=attempt_id and user_id=learner for update;
  if attempt.id is null or attempt.finished_at is not null then raise exception 'No active practice attempt'; end if;
  if attempt.answers ? question_id then return attempt.answers->question_id; end if;
  select x into item from jsonb_array_elements(attempt.items) x where x->>'id'=question_id;
  if item is null then raise exception 'Question is not assigned'; end if;
  key:=coalesce(attempt.answer_key->question_id,learning_private.practice_key_for_item(item));
  if key is null then raise exception 'Question version unavailable; reopen practice'; end if;
  correct := coalesce(learning_private.grade_item(key->'solution',response),false);
  result := jsonb_build_object('correct',correct,'solution',key#>'{solution,value}',
    'explanation',key#>>'{question,explanation}','revision',key#>>'{question,revision}');
  update learning_private.practice_attempts set answers=answers || jsonb_build_object(question_id,result) where id=attempt_id;
  return result;
end;
$function$;

CREATE OR REPLACE FUNCTION learning_private.public_practice_items(assigned jsonb, shuffle_key text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(
    learning_private.public_item(x.item) ||
    case when b.id is null or (jsonb_typeof(x.item->'options')='array' and jsonb_array_length(x.item->'options')>1) then '{}'::jsonb else jsonb_build_object('options',(
      select jsonb_agg(option order by md5(shuffle_key || ':' || b.id || ':' || option),option)
      from jsonb_array_elements_text(b.question->'options') option
    )) end
    order by x.ord),'[]'::jsonb)
  from jsonb_array_elements(assigned) with ordinality x(item,ord)
  left join lateral (
    select x.item->>'id' id, k->'question' question,k->'solution' solution
    from (select coalesce(
      (select a.answer_key->(x.item->>'id') from learning_private.practice_attempts a
        where a.id=case when shuffle_key ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then shuffle_key::uuid end),
      learning_private.practice_key_for_item(x.item)) k) versions
    where k is not null
  ) b on x.item->>'type' in ('fill','meaning','translation')
    and not learning_private.practice_translation_requires_hindi_typing(b.question,b.solution)
    and b.solution->>'value' ~ '[ऀ-ॿ]'
    and jsonb_typeof(b.question->'options')='array'
    and b.question->'options' <> '[]'::jsonb;
$function$;
