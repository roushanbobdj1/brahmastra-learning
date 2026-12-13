begin;
create function public.editorial_publish_batch(selection jsonb)
returns integer language plpgsql security definer set search_path = ''
as $$
declare entry learning_private.editorial_entries; item jsonb; published integer:=0;
begin
  perform learning_private.require_editor();
  if jsonb_typeof(selection) is distinct from 'array' or jsonb_array_length(selection) not between 1 and 20
    then raise exception 'Select 1 to 20 drafts'; end if;
  perform pg_catalog.pg_advisory_xact_lock(584912);
  for item in select value from jsonb_array_elements(selection) order by value->>'id' loop
    select * into entry from learning_private.editorial_entries where id=item->>'id' for update;
    if not found or entry.stage<>'draft' or entry.revision is distinct from (item->>'revision')::int
      then raise exception 'A draft changed. Refresh your selection'; end if;
    if entry.data->>'category'='Current affairs' then raise exception 'Review each current affairs source before publishing'; end if;
    perform public.editorial_save(entry.id,entry.type,entry.revision,entry.data,'publish');
    published:=published+1;
  end loop;
  return published;
end;
$$;
revoke execute on function public.editorial_publish_batch(jsonb) from public,anon,authenticated;
grant execute on function public.editorial_publish_batch(jsonb) to authenticated;
commit;
