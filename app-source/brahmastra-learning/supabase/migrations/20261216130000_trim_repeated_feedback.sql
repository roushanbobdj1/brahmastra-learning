begin;
-- An authored pair copied its revision verbatim into both numbered slots.
-- Keep the answer key and question text unchanged, including saved attempts.
update learning_private.practice_bank
set question=jsonb_set(question,'{revision}',to_jsonb(substring(split_part(question->>'revision',E'\n2. ',1) from 4)))
where published and question->>'format'='paired'
  and split_part(question->>'revision',E'\n2. ',1)='1. '||split_part(question->>'revision',E'\n2. ',2);

-- Only collapse exactly identical explanations; distinct reasoning remains intact.
update learning_private.practice_bank
set question=jsonb_set(question,'{explanation}',to_jsonb(substring(split_part(question->>'explanation',E'\n2. ',1) from 4)))
where published and question->>'format'='paired'
  and split_part(question->>'explanation',E'\n2. ',1)='1. '||split_part(question->>'explanation',E'\n2. ',2);
commit;
