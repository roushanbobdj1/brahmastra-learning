-- Only consulted when creating a learner's numbered path. Keep the prior
-- state in the migration log and never rewrite earned progress or attempts.
create or replace function learning_private.map_legacy_level(s integer, placed boolean)
returns integer language sql immutable set search_path='' as $$
  select 1;
$$;
