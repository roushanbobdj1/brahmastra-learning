begin;

create table public.vocabulary (
  id text primary key,
  en text not null,
  hi text not null,
  example text not null,
  level text not null check (level in ('Beginner','Foundation','Intermediate','Advanced','Master')),
  published boolean not null default true,
  created_at timestamptz not null default now(),
  check (char_length(en) between 2 and 80 and char_length(hi) between 2 and 120 and char_length(example) between 12 and 240)
);
create unique index vocabulary_word on public.vocabulary(lower(en));
create index vocabulary_level on public.vocabulary(level,id) where published;
alter table public.vocabulary enable row level security;
revoke all on public.vocabulary from public,anon,authenticated;
grant select on public.vocabulary to authenticated;
create policy published_vocabulary on public.vocabulary for select to authenticated using (published);

insert into public.vocabulary(id,en,hi,example,level) values
('observe','observe','ध्यान से देखना','Observe what happens before you decide.','Beginner'),
('request','request','अनुरोध','Write a clear request with a deadline.','Beginner'),
('confirm','confirm','पुष्टि करना','Please confirm the meeting time.','Beginner'),
('compare','compare','तुलना करना','Compare two reliable sources.','Foundation'),
('evidence','evidence','प्रमाण','Give evidence for your claim.','Foundation'),
('summarise','summarise','सारांश बनाना','Summarise the main point in one sentence.','Foundation'),
('clarify','clarify','स्पष्ट करना','Ask a question to clarify the plan.','Intermediate'),
('perspective','perspective','दृष्टिकोण','Consider another perspective.','Intermediate'),
('implication','implication','निहितार्थ','Explain the implication of this decision.','Advanced'),
('counterargument','counterargument','प्रतितर्क','Address the counterargument fairly.','Advanced'),
('nuance','nuance','सूक्ष्म अंतर','The answer requires nuance.','Master'),
('synthesis','synthesis','समेकन','Write a synthesis of both views.','Master');

create function public.plan_vocabulary()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('level',level,'available',available) order by ordinal),'[]'::jsonb)
  from (select level,ordinal,(select count(*)::int from public.vocabulary where published and vocabulary.level=bands.level) available
    from unnest(array['Beginner','Foundation','Intermediate','Advanced','Master']) with ordinality bands(level,ordinal)
    order by ordinal) counts
$$;
revoke execute on function public.plan_vocabulary() from public,anon,authenticated;
grant execute on function public.plan_vocabulary() to service_role;

create function public.publish_vocabulary(candidates jsonb)
returns integer language plpgsql security definer set search_path = ''
as $$
declare row jsonb; saved int:=0; word text;
begin
  if jsonb_typeof(candidates) is distinct from 'array' or jsonb_array_length(candidates)>6 or pg_column_size(candidates)>28000
    then raise exception 'Invalid vocabulary batch'; end if;
  perform pg_catalog.pg_advisory_xact_lock(584914);
  for row in select value from jsonb_array_elements(candidates) loop
    word:=lower(btrim(row->>'en'));
    if coalesce(word ~ '^[a-z][a-z -]{1,78}$',false)=false
      or coalesce(char_length(btrim(row->>'hi')) between 2 and 120,false)=false
      or coalesce(btrim(row->>'hi') ~ '[ऀ-ॿ]',false)=false
      or coalesce(char_length(btrim(row->>'example')) between 12 and 240,false)=false
      or coalesce(row->>'level' in ('Beginner','Foundation','Intermediate','Advanced','Master'),false)=false then continue; end if;
    if exists(select 1 from public.vocabulary where lower(en)=word) then continue; end if;
    insert into public.vocabulary(id,en,hi,example,level)
      values(gen_random_uuid()::text,btrim(row->>'en'),btrim(row->>'hi'),btrim(row->>'example'),row->>'level');
    saved:=saved+1;
  end loop;
  return saved;
end $$;
revoke execute on function public.publish_vocabulary(jsonb) from public,anon,authenticated;
grant execute on function public.publish_vocabulary(jsonb) to service_role;

commit;
