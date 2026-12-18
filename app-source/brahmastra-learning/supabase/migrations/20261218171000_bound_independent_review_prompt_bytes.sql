-- Bound both new and retried review batches to the existing conservative byte estimate.
-- Items returned to the unreviewed pool are neither deleted nor approved.
CREATE OR REPLACE FUNCTION public.claim_level_bank_review()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
   select jsonb_agg(item order by ord) into selected from (
     select item,ord,sum(octet_length(item::text)+8) over(order by ord) as total
     from jsonb_array_elements(b.items) with ordinality as e(item,ord)
   ) bounded where total<=11500 or ord=1;
   update learning_private.level_bank_review_batches set items=selected,status='working',started_at=now(),attempts=attempts+1,lease=gen_random_uuid(),error_code=null where id=b.id returning * into b;
 else
   select a.level_number,a.language into lev,lang from learning_private.level_questions a join learning_private.level_question_bank q on q.id=a.question_id
   where a.level_number<=500 and q.owner_release_selected and not q.reviewed
   and not exists(select 1 from learning_private.level_bank_review_results z where z.question_id=q.id and z.content_hash=md5(q.question::text||q.solution::text))
   order by a.level_number,a.language,a.position limit 1;
   if not found then update learning_private.level_quality_control set review_enabled=false where singleton;return null;end if;
   select jsonb_agg(item order by position) into selected from (
     select item,position,row_number() over(order by position) as ord,sum(octet_length(item::text)+8) over(order by position) as total from (
       select to_jsonb(x) as item,x.position from (
         select q.id,a.position,q.question,q.solution,md5(q.question::text||q.solution::text) content_hash
         from learning_private.level_questions a join learning_private.level_question_bank q on q.id=a.question_id
         where a.level_number=lev and a.language=lang and q.owner_release_selected and not q.reviewed
         and not exists(select 1 from learning_private.level_bank_review_results z where z.question_id=q.id and z.content_hash=md5(q.question::text||q.solution::text))
         order by a.position limit 12
       )x
     ) candidates
   ) bounded where total<=11500 or ord=1;
   if selected is null then return null;end if;
   insert into learning_private.level_bank_review_batches(level_number,language,items) values(lev,lang,selected) returning * into b;
 end if;
 select curriculum into context from learning_private.level_catalog where level_number=b.level_number;
 select coalesce(jsonb_agg(item order by ord),'[]'::jsonb) into examples from (
   select item,ord,sum(octet_length(item::text)+8) over(order by ord) as total from (
     select to_jsonb(x)-'ord' as item,x.ord from (
       select q.question->>'prompt' prompt,q.semantic_key,row_number() over(order by abs(a.level_number-b.level_number),a.position,q.id) as ord
       from learning_private.level_questions a join learning_private.level_question_bank q on q.id=a.question_id
       where a.language=b.language and q.reviewed and a.level_number between greatest(1,b.level_number-3) and b.level_number+3
       order by abs(a.level_number-b.level_number),a.position,q.id limit 30
     )x
   ) candidates
 ) bounded where total<=2500;
 insert into learning_private.level_quality_slots(kind) values('review');
 return jsonb_build_object('id',b.id,'lease',b.lease,'level',b.level_number,'language',b.language,'curriculum',context,'items',b.items,'examples',examples);
end$function$;