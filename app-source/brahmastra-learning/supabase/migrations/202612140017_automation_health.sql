begin;

create or replace function public.publish_vocabulary(candidates jsonb)
returns integer language plpgsql security definer set search_path = ''
as $$
declare item jsonb; saved int:=0; word text;
begin
  if jsonb_typeof(candidates) is distinct from 'array' or jsonb_array_length(candidates)>24 or pg_column_size(candidates)>35000
    then raise exception 'Invalid vocabulary batch'; end if;
  perform pg_catalog.pg_advisory_xact_lock(584914);
  for item in select value from jsonb_array_elements(candidates) loop
    word:=learning_private.normal_word(item->>'en');
    if coalesce(word ~ '^[a-z][a-z -]{1,78}$',false)=false
      or coalesce(char_length(btrim(item->>'hi')) between 2 and 120,false)=false
      or coalesce(btrim(item->>'hi') ~ '[ऀ-ॿ]',false)=false
      or coalesce(char_length(btrim(item->>'example')) between 12 and 240,false)=false
      or coalesce(char_length(btrim(item->>'exampleHi')) between 8 and 360,false)=false
      or coalesce(item->>'level' in ('Beginner','Foundation','Intermediate','Advanced','Master'),false)=false then continue; end if;
    if exists(select 1 from public.vocabulary where learning_private.normal_word(en)=word) then continue; end if;
    insert into public.vocabulary(id,en,hi,example,example_hi,level)
      values(gen_random_uuid()::text,btrim(item->>'en'),btrim(item->>'hi'),btrim(item->>'example'),btrim(item->>'exampleHi'),item->>'level');
    saved:=saved+1;
  end loop;
  return saved;
end;
$$;

create function public.unassigned_daily_inventory()
returns jsonb language sql stable security definer set search_path=''
as $$
  select jsonb_build_object(
    'words',(select count(*) from public.vocabulary v where v.published and not exists(
      select 1 from learning_private.shared_words w where w.word_id=v.id)),
    'article_titles',coalesce((select jsonb_agg(title) from (
      select a.data->>'title' title from public.articles a order by position desc,id limit 150) topics),'[]'),
    'recent_words',coalesce((select jsonb_agg(en) from (
      select en from public.vocabulary order by created_at desc limit 300) words),'[]'));
$$;

create function public.publish_knowledge_topics(candidates jsonb)
returns integer language plpgsql security definer set search_path=''
as $$
declare item jsonb; id_key text; written int:=0;
begin
  if jsonb_typeof(candidates) is distinct from 'array' or jsonb_array_length(candidates)>8 or pg_column_size(candidates)>55000
    then raise exception 'Invalid knowledge batch'; end if;
  perform pg_catalog.pg_advisory_xact_lock(584916);
  for item in select value from jsonb_array_elements(candidates) loop
    begin
      perform learning_private.validate_content('article',item);
      if item->>'category'='Current affairs' and (item->>'verifiedAt' is null or item->>'eventDate' is null) then continue; end if;
      if item ? 'practice' and (coalesce(item#>>'{practice,answer}','') !~ '^[0-3]$'
        or coalesce(jsonb_array_length(item#>'{practice,options}'),0)<>4
        or coalesce(char_length(item#>>'{practice,prompt}'),0)<8 or coalesce(char_length(item#>>'{practice,explanation}'),0)<8)
      then continue; end if;
      if exists(select 1 from public.articles a where learning_private.normal_word(a.data->>'title')=learning_private.normal_word(item->>'title')
        or (item ? 'practice' and learning_private.normal_word(a.data#>>'{practice,prompt}')=learning_private.normal_word(item#>>'{practice,prompt}'))) then continue; end if;
      id_key:=gen_random_uuid()::text;
      item:=item || jsonb_build_object('id',id_key);
      insert into learning_private.editorial_entries(id,type,stage,data,origin) values(id_key,'article','published',item,'gemini');
      insert into learning_private.editorial_versions(id,revision,stage,data) values(id_key,1,'published',item);
      perform learning_private.apply_publication(id_key,'article',item,true);
      written:=written+1;
    exception when raise_exception or invalid_datetime_format or invalid_text_representation then
      continue;
    end;
  end loop;
  return written;
end;
$$;

create function public.study_progress_summary()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare learner uuid:=auth.uid();
begin
  perform learning_private.require_learner(learner);
  return jsonb_build_object(
    'knowledge',(select count(*) from learning_private.daily_knowledge_learning where user_id=learner),
    'words',(select count(*) from learning_private.daily_word_learning where user_id=learner),
    'word_tests',(select count(*) from learning_private.daily_word_tests where user_id=learner),
    'daily',(select jsonb_build_object('count',count(*),'average',round(avg(100.0*score/total)))
      from public.quiz_results where user_id=learner),
    'weekly',(select jsonb_build_object('count',count(*),'average',round(avg(
      100.0*(result->>'score')::numeric/(result->>'total')::numeric)))
      from learning_private.weekly_quizzes where user_id=learner and result is not null));
end;
$$;

create function public.admin_study_health()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare today date:=learning_private.common_today();
begin
  perform learning_private.require_editor();
  return jsonb_build_object(
    'students',(select count(*) from public.learning_plans p where not exists(select 1 from learning_private.content_admins a where a.user_id=p.user_id)),
    'active',(select count(distinct user_id) from learning_private.study_ticks where study_date>=today-6),
    'study_days',(select count(*) from learning_private.study_days where completed_on is not null),
    'study_hours',(select round(count(*)::numeric/240,2) from learning_private.study_ticks),
    'quiz_editions',(select count(*) from learning_private.shared_editions where quiz is not null),
    'word_editions',(select count(distinct day) from learning_private.shared_words),
    'knowledge_editions',(select count(*) from learning_private.shared_editions where knowledge is not null),
    'today',(select jsonb_build_object('quiz',coalesce(jsonb_array_length(quiz),0),
      'words',(select count(*) from learning_private.shared_words where day=today),
      'knowledge',coalesce(jsonb_array_length(knowledge),0)) from learning_private.shared_editions where day=today),
    'tomorrow',(select jsonb_build_object('quiz',coalesce(jsonb_array_length(quiz),0),
      'words',(select count(*) from learning_private.shared_words where day=today+1),
      'knowledge',coalesce(jsonb_array_length(knowledge),0)) from learning_private.shared_editions where day=today+1));
end;
$$;

create table public.game_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  game text not null check(game in ('match','sentence','speed','memory','spell','grammar')),
  difficulty text not null check(difficulty in ('steady','challenge')),
  score integer not null check(score between 0 and 1000),
  created_at timestamptz not null default now()
);
create index game_results_recent on public.game_results(user_id,created_at desc);
alter table public.game_results enable row level security;
revoke all on public.game_results from public,anon,authenticated;
grant select,insert(game,difficulty,score) on public.game_results to authenticated;
create policy read_own_games on public.game_results for select to authenticated using ((select auth.uid())=user_id);
create policy add_own_games on public.game_results for insert to authenticated with check(
  (select auth.uid())=user_id and exists(select 1 from public.learning_plans p where p.user_id=game_results.user_id)
);
revoke execute on function public.unassigned_daily_inventory(),public.publish_knowledge_topics(jsonb) from public,anon,authenticated;
grant execute on function public.unassigned_daily_inventory(),public.publish_knowledge_topics(jsonb) to service_role;
revoke execute on function public.study_progress_summary(),public.admin_study_health() from public,anon,authenticated;
grant execute on function public.study_progress_summary(),public.admin_study_health() to authenticated;
commit;
