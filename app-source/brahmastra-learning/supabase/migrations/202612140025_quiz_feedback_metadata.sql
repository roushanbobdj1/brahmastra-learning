begin;
-- Expose review labels without disclosing scoring data before submission.
create or replace function learning_private.public_questions(items jsonb)
returns jsonb language sql immutable set search_path = ''
as $$
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id',item->'id','kind',item->'kind','prompt',item->'prompt','options',item->'options',
    'topic',item->'topic','skill',item->'skill',
    'source',item->'source','eventDate',item->'eventDate','verifiedAt',item->'verifiedAt'
  )) order by ordinal)
  from jsonb_array_elements(items) with ordinality q(item,ordinal)
$$;
commit;
