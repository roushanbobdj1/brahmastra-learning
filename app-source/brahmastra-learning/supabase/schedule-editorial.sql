-- Set brahmastra_editorial_cron_secret in Vault to match EDITORIAL_CRON_SECRET.
-- Use the existing brahmastra_project_url Vault entry.
do $$
begin
  if (select count(distinct name) from vault.decrypted_secrets
    where name in ('brahmastra_project_url','brahmastra_editorial_cron_secret')) <> 2 then
    raise exception 'Set the two editorial Cron entries in Vault first';
  end if;
end;
$$;

select cron.schedule('brahmastra-editorial','*/5 * * * *',$job$
  select net.http_post(
    url := (select rtrim(decrypted_secret,'/') from vault.decrypted_secrets
      where name='brahmastra_project_url' limit 1) || '/functions/v1/editorial-ai',
    headers := jsonb_build_object('Content-Type','application/json','x-editorial-cron',
      (select decrypted_secret from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret' limit 1)),
    body := '{}'::jsonb, timeout_milliseconds := 60000
  )
  where exists (
    select 1 from learning_private.generation_settings s
    where s.enabled and s.run_time <= (now() at time zone 'Asia/Kolkata')::time
  ) and not exists (
    select 1 from learning_private.generation_runs r
    where r.scope='scheduled' and r.day=(now() at time zone 'Asia/Kolkata')::date
  );
$job$);

-- Reuse the editorial function and secret if either day is still incomplete.
select cron.schedule('brahmastra-daily-edition-retry','20 2,6,10 * * *',$job$
  select net.http_post(
    url := (select rtrim(decrypted_secret,'/') from vault.decrypted_secrets
      where name='brahmastra_project_url' limit 1) || '/functions/v1/editorial-ai',
    headers := jsonb_build_object('Content-Type','application/json','x-editorial-cron',
      (select decrypted_secret from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret' limit 1)),
    body := '{"dailyRetry":true}'::jsonb, timeout_milliseconds := 60000
  );
$job$);
