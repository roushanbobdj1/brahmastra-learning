begin;

-- A claimed word is reserved for one learner and one game before it is shown.
-- The unique key also prevents two devices from reserving the same question.
create table public.game_question_history (
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  game text not null check (game in ('match','sentence','speed','memory','grammar')),
  language text not null check (language in ('en','hi')),
  word_id text not null references public.vocabulary(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id,game,language,word_id)
);
create index game_question_history_recent on public.game_question_history(user_id,seen_at desc);
alter table public.game_question_history enable row level security;
revoke all on public.game_question_history from public,anon,authenticated;
grant select,insert(game,language,word_id) on public.game_question_history to authenticated;
create policy read_own_game_questions on public.game_question_history for select to authenticated
  using ((select auth.uid())=user_id);
create policy claim_own_game_questions on public.game_question_history for insert to authenticated
  with check ((select auth.uid())=user_id);

create function public.claim_game_questions(p_game text,p_language text,p_word_ids text[],p_limit integer default 5)
returns text[] language plpgsql security invoker set search_path = '' as $$
declare
  candidate text;
  claimed text;
  chosen text[] := array[]::text[];
begin
  if (select auth.uid()) is null then raise exception 'Sign in to play'; end if;
  if p_game is null or p_game not in ('match','sentence','speed','memory','grammar')
    or p_language is null or p_language not in ('en','hi')
    or p_word_ids is null or cardinality(p_word_ids)>1200 or p_limit is null or p_limit not between 1 and 10 then
    raise exception 'Invalid game request';
  end if;
  foreach candidate in array p_word_ids loop
    exit when cardinality(chosen)>=p_limit;
    if candidate is null or not exists (select 1 from public.vocabulary v where v.id=candidate and v.published) then continue; end if;
    claimed := null;
    insert into public.game_question_history(game,language,word_id)
      values(p_game,p_language,candidate)
      on conflict do nothing returning word_id into claimed;
    if claimed is not null then chosen := array_append(chosen,claimed); end if;
  end loop;
  return chosen;
end $$;
revoke execute on function public.claim_game_questions(text,text,text[],integer) from public,anon,authenticated;
grant execute on function public.claim_game_questions(text,text,text[],integer) to authenticated;

commit;
