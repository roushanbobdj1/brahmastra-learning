begin;
do $$
declare s integer; l text; q record;
begin
 if learning_private.practice_family('Choose one answer: Ravi · Patna — Pick the correct verb.') is distinct from learning_private.practice_family('Choose one answer: Mira · Agra — Pick the correct verb!') then raise exception 'Cosmetic variants not recognized'; end if;
 if learning_private.practice_family('Pick a verb')=learning_private.practice_family('Pick an adjective') then raise exception 'Different skills merged'; end if;
 if (select count(*) from learning_private.practice_bank where published and question->>'review_method'='editorial_diversity_v1')<190 then raise exception 'Diverse vocabulary batch missing'; end if;
 if exists(select 1 from learning_private.practice_bank where published and question->>'review_method'='editorial_diversity_v1' and (not learning_private.grade_item(solution,jsonb_build_object('value',solution->'value'))
 or (question->>'type' in ('meaning','fill','translation') and (jsonb_array_length(question->'options')<>4 or (select count(*) from jsonb_array_elements_text(question->'options') o where learning_private.grade_item(solution,jsonb_build_object('value',o)))<>1))
 or not learning_private.practice_feedback_good(question->>'revision',language) or not learning_private.practice_feedback_good(question->>'learning_note',language)
 or not learning_private.practice_feedback_good(case when question->>'type'='translation' then replace(question->>'explanation',solution->>'value','') else question->>'explanation' end,language))) then raise exception 'New vocabulary failed quality check'; end if;
 if exists(select 1 from learning_private.practice_bank where published and source='curated-quality' and question->>'explanation'~'।।') then raise exception 'Hindi duplicated punctuation'; end if;
 if exists(select 1 from learning_private.practice_bank where published and question->>'type'='fill' and jsonb_typeof(question->'options')='array' and jsonb_array_length(question->'options')=3) then raise exception 'Three-choice fill remains'; end if;
 if exists(select 1 from learning_private.practice_diversity_backup_20261217 old where learning_private.practice_key_for_item(learning_private.public_item(old.question)||jsonb_build_object('id',old.id)) is null) then raise exception 'Historical answer version missing'; end if;
 foreach s in array array[1,6,10,11,21,30,31,46,60,61,81,100,101,126,150] loop
  foreach l in array array['en','hi'] loop
   if (select count(*) from learning_private.practice_candidates(s,l))<10 then raise exception 'Insufficient curriculum coverage at %/%',s,l; end if;
   if exists(select 1 from learning_private.practice_candidates(s,l) where curriculum_day>learning_private.practice_day_limit(s)) then raise exception 'Future curriculum day leaked'; end if;
  end loop;
 end loop;
 if exists(select 1 from learning_private.practice_bank where published and source='gemini' and question->>'type'<>'translation' and (not learning_private.practice_feedback_good(question->>'explanation',language) or not learning_private.practice_feedback_good(question->>'revision',language) or not learning_private.practice_feedback_good(question->>'learning_note',language)) and exists(select 1 from learning_private.practice_candidates(step_number,language) c where c.id=practice_bank.id)) then raise exception 'Legacy invalid feedback eligible'; end if;
end $$;
rollback;
