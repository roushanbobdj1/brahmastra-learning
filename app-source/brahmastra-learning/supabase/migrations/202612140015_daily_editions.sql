begin;

create table learning_private.shared_editions (
  day date primary key,
  quiz jsonb,
  knowledge jsonb
);
create table learning_private.shared_words (
  day date not null references learning_private.shared_editions(day) on delete cascade,
  position integer not null,
  word_id text not null unique references public.vocabulary(id),
  snapshot jsonb not null,
  primary key (day,position)
);
create table learning_private.daily_word_learning (
  user_id uuid not null references auth.users(id) on delete cascade,
  word_id text not null references learning_private.shared_words(word_id),
  learned_at timestamptz not null default now(),
  primary key (user_id,word_id)
);
create table learning_private.daily_word_tests (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null references learning_private.shared_editions(day),
  result jsonb not null,
  primary key (user_id,day)
);
create table learning_private.daily_knowledge_learning (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null references learning_private.shared_editions(day),
  article_id text not null,
  completed_at timestamptz not null default now(),
  primary key (user_id,day,article_id)
);
alter table learning_private.shared_editions enable row level security;
alter table learning_private.shared_words enable row level security;
alter table learning_private.daily_word_learning enable row level security;
alter table learning_private.daily_word_tests enable row level security;
alter table learning_private.daily_knowledge_learning enable row level security;
alter table public.vocabulary add column example_hi text check(char_length(example_hi)<=360);

create function learning_private.common_today()
returns date language sql stable set search_path=''
as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create function public.prepare_shared_edition(edition_day date)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  edition learning_private.shared_editions;
  selection jsonb;
  available integer;
begin
  if edition_day not between learning_private.common_today() and learning_private.common_today()+1 then
    raise exception 'Choose today or tomorrow';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(584915);
  insert into learning_private.shared_editions(day) values(edition_day) on conflict do nothing;
  select * into edition from learning_private.shared_editions where day=edition_day;

  if edition.quiz is null then
    with seen as (
      select distinct lower(btrim(q->>'prompt')) as prompt
      from learning_private.shared_editions d cross join lateral jsonb_array_elements(d.quiz) q
      where d.day between edition_day-21 and edition_day-1
    ), options as (
      select distinct on (lower(btrim(q.data->>'prompt'))) q.id,q.data,seen.prompt is not null as reused
      from learning_private.questions q left join seen on seen.prompt=lower(btrim(q.data->>'prompt'))
      where q.published and
        (q.kind in ('gk','skill') or coalesce(q.data->>'level','Beginner') in ('Beginner','Foundation'))
        and (not (q.data ? 'eventDate') or (q.data->>'eventDate' ~ '^\d{4}-\d{2}-\d{2}$'
          and q.data->>'eventDate' between (edition_day-7)::text and edition_day::text
          and q.data->>'source' like 'https://%' and q.data ? 'verifiedAt'))
      order by lower(btrim(q.data->>'prompt')),q.id
    ), ranked as (
      select *,row_number() over(partition by data->>'kind' order by reused,md5(edition_day::text||id)) as variety
      from options
    ), picked as (
      select data,reused,variety,id from ranked order by reused,variety,md5(edition_day::text||id) limit 10
    )
    select jsonb_agg(data order by reused,variety,md5(edition_day::text||id)) into selection from picked;
    if jsonb_array_length(selection)=10 then
      update learning_private.shared_editions set quiz=selection where day=edition_day;
    end if;
  end if;

  if edition.knowledge is null then
    with seen as (
      select q->>'id' as id
      from learning_private.shared_editions d cross join lateral jsonb_array_elements(d.knowledge) q
      where d.day<edition_day
    ), choices as (
      select a.id,a.data,row_number() over(partition by a.data->>'category' order by md5(edition_day::text||a.id)) seq
      from public.articles a
      where a.published and not exists(select 1 from seen where seen.id=a.id)
        and (not (a.data ? 'eventDate') or (a.data->>'eventDate' between (edition_day-7)::text and edition_day::text
          and a.data->>'source' like 'https://%' and a.data ? 'verifiedAt'))
    ), verified_news as (
      select 'news-'||q.id as id,1 as seq,jsonb_build_object(
        'id','news-'||q.id,'kind','GK','category','Current affairs','title',q.data->>'topic',
        'summary',q.data->>'prompt','paragraphs',jsonb_build_array(q.data->>'explanation'),
        'action','Open the source and check the event date.',
        'source',q.data->>'source','eventDate',q.data->>'eventDate','verifiedAt',q.data->>'verifiedAt',
        'practice',jsonb_build_object('prompt',q.data->>'prompt','options',q.data->'options',
          'answer',q.data->'answer','explanation',q.data->>'explanation')) as data
      from learning_private.questions q where q.published and q.data->>'category'='Current affairs'
        and q.data->>'eventDate' between (edition_day-7)::text and edition_day::text
        and q.data->>'source' like 'https://%' and q.data ? 'verifiedAt'
        and not exists(select 1 from seen where seen.id='news-'||q.id)
      order by q.data->>'eventDate' desc,q.id limit 1
    ), combined as (
      select id,seq,data from choices union all select id,seq,data from verified_news
    )
    select jsonb_agg(data order by data->>'category',id) into selection
      from (select id,data from combined order by (data->>'category'='Current affairs') desc,seq,md5(edition_day::text||id) limit 6) picked;
    if selection is not null then
      update learning_private.shared_editions set knowledge=selection where day=edition_day;
    end if;
  end if;

  select count(*) into available from learning_private.shared_words where day=edition_day;
  if available=0 then
    with picked as (
      select v.* from public.vocabulary v where v.published and
        not exists(select 1 from learning_private.shared_words s where s.word_id=v.id)
      order by v.created_at,v.id limit 10
    )
    insert into learning_private.shared_words(day,position,word_id,snapshot)
    select edition_day,row_number() over(order by created_at,id),id,
      jsonb_build_object('id',id,'en',en,'hi',hi,'example',example,'example_hi',example_hi,'level',level)
    from picked where (select count(*) from picked)=10;
  end if;
  return (select jsonb_build_object('quiz',coalesce(jsonb_array_length(quiz),0),
    'knowledge',coalesce(jsonb_array_length(knowledge),0),
    'words',(select count(*) from learning_private.shared_words where day=edition_day))
    from learning_private.shared_editions where day=edition_day);
end;
$$;

create or replace function public.get_daily_quiz(default_timezone text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare learner uuid:=auth.uid(); today date:=learning_private.common_today(); items jsonb;
begin
  perform learning_private.require_learner(learner);
  select questions into items from learning_private.daily_quiz where user_id=learner and day=today;
  if not found then
    if not exists(select 1 from learning_private.shared_editions where day=today and quiz is not null) then
      perform public.prepare_shared_edition(today);
    end if;
    insert into learning_private.daily_quiz(user_id,day,questions)
      select learner,day,quiz from learning_private.shared_editions where day=today and quiz is not null
      on conflict do nothing;
    select questions into items from learning_private.daily_quiz where user_id=learner and day=today;
  end if;
  if items is null then raise exception 'The common Daily Quiz is still being prepared'; end if;
  return jsonb_build_object('day',today,'questions',learning_private.public_questions(items),'result',
    (select to_jsonb(r)-'user_id' from public.quiz_results r where r.user_id=learner and r.day=today));
end;
$$;

create function public.study_quiz_history(weekly boolean, selected_day date default null)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare learner uuid:=auth.uid();
begin
  perform learning_private.require_learner(learner);
  if weekly then
    if selected_day is null then
      return coalesce((select jsonb_agg(jsonb_build_object('day',week_start,'score',result->'score','total',result->'total')
        order by week_start desc) from learning_private.weekly_quizzes where user_id=learner and result is not null),'[]');
    end if;
    return (select jsonb_build_object('day',week_start,'result',result,'questions',learning_private.public_questions(questions))
      from learning_private.weekly_quizzes where user_id=learner and week_start=selected_day and result is not null);
  end if;
  if selected_day is null then
    return coalesce((select jsonb_agg(jsonb_build_object('day',days.day,'score',r.score,'total',r.total) order by days.day desc)
      from (select day from public.quiz_results where user_id=learner union
        select day from learning_private.shared_editions where quiz is not null and day<learning_private.common_today()) days
      left join public.quiz_results r on r.day=days.day and r.user_id=learner),'[]');
  end if;
  if exists(select 1 from public.quiz_results r where r.user_id=learner and r.day=selected_day) then
    return (select jsonb_build_object('day',r.day,'result',to_jsonb(r)-'user_id','questions',learning_private.public_questions(d.questions))
      from public.quiz_results r join learning_private.daily_quiz d using(user_id,day)
      where r.user_id=learner and r.day=selected_day);
  end if;
  return (select jsonb_build_object('day',d.day,'questions',d.quiz,'revision',true)
    from learning_private.shared_editions d
    where d.day=selected_day and d.day<learning_private.common_today() and d.quiz is not null);
end;
$$;

create function public.study_daily_content(selected_day date default null)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare learner uuid:=auth.uid(); today date:=learning_private.common_today(); requested date:=coalesce(selected_day,today);
begin
  perform learning_private.require_learner(learner);
  if requested>today then raise exception 'This date is not available yet'; end if;
  if requested=today and not exists(select 1 from learning_private.shared_editions where day=today) then
    perform public.prepare_shared_edition(today);
  end if;
  return jsonb_build_object('day',requested,
    'dates',coalesce((select jsonb_agg(jsonb_build_object('day',e.day,'knowledge',e.knowledge is not null,
      'words',exists(select 1 from learning_private.shared_words w where w.day=e.day)) order by e.day desc)
      from learning_private.shared_editions e where e.day<=today),'[]'),
    'words',coalesce((select jsonb_agg(w.snapshot || jsonb_build_object('learned',l.word_id is not null)
      order by w.position) from learning_private.shared_words w left join learning_private.daily_word_learning l
      on l.word_id=w.word_id and l.user_id=learner where w.day=requested),'[]'),
    'word_result',(select result from learning_private.daily_word_tests where user_id=learner and day=requested),
    'knowledge',coalesce((select jsonb_agg(a.item || jsonb_build_object('completed',l.article_id is not null) order by a.position)
      from learning_private.shared_editions e cross join lateral jsonb_array_elements(e.knowledge) with ordinality a(item,position)
      left join learning_private.daily_knowledge_learning l
      on l.user_id=learner and l.day=e.day and l.article_id=a.item->>'id' where e.day=requested),'[]'));
end;
$$;

create function public.study_mark_word(word_key text)
returns void language plpgsql security definer set search_path=''
as $$
declare learner uuid:=auth.uid();
begin
  perform learning_private.require_learner(learner);
  if not exists(select 1 from learning_private.shared_words where word_id=word_key and day<=learning_private.common_today())
    then raise exception 'Word is not available'; end if;
  insert into learning_private.daily_word_learning(user_id,word_id) values(learner,word_key) on conflict do nothing;
  insert into public.word_reviews(user_id,word_id,next_on,strength)
    values(learner,word_key,learning_private.learner_day(learner)+1,1) on conflict do nothing;
end;
$$;

create function learning_private.normal_word(value text)
returns text language sql immutable set search_path=''
as $$ select normalize(lower(regexp_replace(trim(value), '\s+', ' ', 'g')),NFC) $$;

create function public.study_grade_words(selected_day date, picks jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare learner uuid:=auth.uid(); w record; expected text; submitted text; answers jsonb:='{}'; score integer:=0; item_correct boolean;
begin
  perform learning_private.require_learner(learner);
  if selected_day>learning_private.common_today() or jsonb_typeof(picks) is distinct from 'object' or pg_column_size(picks)>10000
    then raise exception 'Invalid vocabulary test'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(learner::text,89118));
  if (select count(*) from learning_private.shared_words assignment join learning_private.daily_word_learning l
    on l.word_id=assignment.word_id and l.user_id=learner where assignment.day=selected_day)<>10 then
    raise exception 'Mark all ten words as learned first';
  end if;
  for w in select * from learning_private.shared_words where day=selected_day order by position loop
    expected:=w.snapshot->>case when mod(w.position-1,5) in (0,2) then 'hi' else 'en' end;
    submitted:=picks->>w.word_id;
    if coalesce(char_length(trim(submitted)),0) not between 1 and 160 then raise exception 'Answer all ten questions'; end if;
    item_correct:=learning_private.normal_word(expected)=learning_private.normal_word(submitted);
    if item_correct then score:=score+1; end if;
    answers:=answers || jsonb_build_object(w.word_id,jsonb_build_object('correct',item_correct,'answer',expected));
    insert into public.word_reviews(user_id,word_id,next_on,strength)
      values(learner,w.word_id,learning_private.learner_day(learner)+1,case when item_correct then 1 else 0 end)
      on conflict(user_id,word_id) do update set
        strength=case when item_correct then least(word_reviews.strength+1,5) else 0 end,
        next_on=learning_private.learner_day(learner)+case when item_correct then
          (array[1,2,4,7,14,30])[least(word_reviews.strength+1,5)+1] else 1 end;
  end loop;
  answers:=jsonb_build_object('score',score,'answers',answers);
  insert into learning_private.daily_word_tests values(learner,selected_day,answers)
    on conflict(user_id,day) do update set result=excluded.result;
  return answers;
end;
$$;

create function public.study_mark_knowledge(selected_day date, article_key text)
returns void language plpgsql security definer set search_path=''
as $$
declare learner uuid:=auth.uid();
begin
  perform learning_private.require_learner(learner);
  if selected_day>learning_private.common_today() or not exists(
    select 1 from learning_private.shared_editions e cross join lateral jsonb_array_elements(e.knowledge) a
    where e.day=selected_day and a->>'id'=article_key) then raise exception 'Topic is not available'; end if;
  insert into learning_private.daily_knowledge_learning(user_id,day,article_id)
    values(learner,selected_day,article_key) on conflict do nothing;
end;
$$;

revoke execute on function public.prepare_shared_edition(date) from public,anon,authenticated;
grant execute on function public.prepare_shared_edition(date) to service_role;
revoke execute on function public.study_quiz_history(boolean,date),public.study_daily_content(date),
  public.study_mark_word(text),public.study_grade_words(date,jsonb),public.study_mark_knowledge(date,text)
  from public,anon,authenticated;
grant execute on function public.study_quiz_history(boolean,date),public.study_daily_content(date),
  public.study_mark_word(text),public.study_grade_words(date,jsonb),public.study_mark_knowledge(date,text)
  to authenticated;
commit;
