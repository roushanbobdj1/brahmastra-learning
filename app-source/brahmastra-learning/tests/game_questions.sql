-- Claiming questions must be persistent per learner and game, with no repeats.
begin;
grant usage on schema auth to authenticated;
insert into auth.users(id,email) values
 ('b5000000-0000-4000-8000-000000000001','game-one@example.test'),
 ('b5000000-0000-4000-8000-000000000002','game-two@example.test');
select set_config('request.jwt.claim.sub','b5000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $$
declare ids text[]; first_claim text[]; second_claim text[]; exhausted text[];
begin
  select array_agg(id order by id) into ids from (select id from public.vocabulary where published order by id limit 3) pool;
  first_claim := public.claim_game_questions('match','en',ids,2);
  second_claim := public.claim_game_questions('match','en',ids,2);
  exhausted := public.claim_game_questions('match','en',ids,2);
  if cardinality(first_claim)<>2 or cardinality(second_claim)<>1 or cardinality(exhausted)<>0 then
    raise exception 'Fresh questions repeated or the pool was not exhausted';
  end if;
  if first_claim && second_claim then raise exception 'The same word was reserved twice'; end if;
  if cardinality(public.claim_game_questions('speed','en',ids,2))<>2 then
    raise exception 'A different game should have its own question pool'; end if;
end $$;
select set_config('request.jwt.claim.sub','b5000000-0000-4000-8000-000000000002',true);
do $$
declare ids text[];
begin
  select array_agg(id order by id) into ids from (select id from public.vocabulary where published order by id limit 3) pool;
  if cardinality(public.claim_game_questions('match','en',ids,2))<>2 then
    raise exception 'Another learner could not receive their own questions'; end if;
  if (select count(*) from public.game_question_history)<>2 then
    raise exception 'A learner could read another learner’s question history'; end if;
end $$;
rollback;
