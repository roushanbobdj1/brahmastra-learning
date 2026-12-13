-- In Supabase Vault, first create "brahmastra_project_url" and
-- "brahmastra_cron_secret". The second value must match CRON_SHARED_SECRET.
-- Enable Cron (pg_cron) and pg_net in the project before running this file.
do $$
begin
  if (select count(distinct name) from vault.decrypted_secrets
    where name in ('brahmastra_project_url', 'brahmastra_cron_secret')) <> 2 then
    raise exception 'Create the project URL and the shared cron secret in Vault first';
  end if;
end
$$;

select cron.schedule('brahmastra-study-reminders', '* * * * *', $$
  select net.http_post(
    url := (select rtrim(decrypted_secret, '/') from vault.decrypted_secrets
        where name = 'brahmastra_project_url' limit 1) || '/functions/v1/push-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets
          where name = 'brahmastra_cron_secret' limit 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
$$);
