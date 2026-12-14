begin;
-- Preserve publisher credit and distinguish reported dates from event dates.
create or replace function learning_private.public_questions(items jsonb)
returns jsonb language sql immutable set search_path = ''
as $$
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id',item->'id','kind',item->'kind','prompt',item->'prompt','options',item->'options',
    'topic',item->'topic','skill',item->'skill',
    'source',item->'source','sourceTitle',item->'sourceTitle',
    'dateBasis',item->'dateBasis','sourcePublishedAt',item->'sourcePublishedAt','eventDate',item->'eventDate','verifiedAt',item->'verifiedAt'
  )) order by ordinal)
  from jsonb_array_elements(items) with ordinality q(item,ordinal)
$$;

create or replace function public.prepare_shared_edition(edition_day date)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  edition learning_private.shared_editions;
  selection jsonb;
  available integer; existing_topics jsonb; topic_slots integer;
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

  existing_topics:=coalesce(edition.knowledge,'[]'::jsonb);
  topic_slots:=greatest(0,6-jsonb_array_length(existing_topics));
  if topic_slots>0 or not exists(select 1 from jsonb_array_elements(existing_topics) k where k->>'category'='Current affairs') then
    with seen as (
      select q->>'id' as id
      from learning_private.shared_editions d cross join lateral jsonb_array_elements(d.knowledge) q
      where d.day<=edition_day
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
        'source',q.data->>'source','sourceTitle',q.data->>'sourceTitle',
        'dateBasis',q.data->>'dateBasis','sourcePublishedAt',q.data->>'sourcePublishedAt','eventDate',q.data->>'eventDate','verifiedAt',q.data->>'verifiedAt',
        'practice',jsonb_build_object('prompt',q.data->>'prompt','options',q.data->'options',
          'answer',q.data->'answer','explanation',q.data->>'explanation')) as data
      from learning_private.questions q where q.published and q.data->>'category'='Current affairs'
        and not exists(select 1 from jsonb_array_elements(existing_topics) k where k->>'category'='Current affairs')
        and q.data->>'eventDate' between (edition_day-7)::text and edition_day::text
        and q.data->>'source' like 'https://%' and q.data ? 'verifiedAt'
        and not exists(select 1 from seen where seen.id='news-'||q.id)
      order by q.data->>'eventDate' desc,q.id limit 1
    ), combined as (
      select id,seq,data from choices union all select id,seq,data from verified_news
    )
    select jsonb_agg(data order by data->>'category',id) into selection
      from (select id,data from combined
        where topic_slots>0 or data->>'category'='Current affairs'
        order by (data->>'category'='Current affairs') desc,seq,md5(edition_day::text||id) limit greatest(1,topic_slots)) picked;
    if selection is not null then
      update learning_private.shared_editions set knowledge=existing_topics || selection where day=edition_day;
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


commit;
