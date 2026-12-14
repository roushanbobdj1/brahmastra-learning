-- Secrets stay in Vault. The reserve RPC checks due targets, backoff and in-flight work.
select cron.schedule('brahmastra-editorial','*/5 * * * *',$job$
  select net.http_post(
    url := (select rtrim(decrypted_secret,'/') from vault.decrypted_secrets
      where name='brahmastra_project_url' limit 1) || '/functions/v1/editorial-ai',
    headers := jsonb_build_object('Content-Type','application/json','x-editorial-cron',
      (select decrypted_secret from vault.decrypted_secrets where name='brahmastra_editorial_cron_secret' limit 1)),
    body := '{}'::jsonb, timeout_milliseconds := 120000
  )
  where exists(select 1 from learning_private.generation_settings s where s.enabled
    and s.run_time <= (now() at time zone 'Asia/Kolkata')::time);
$job$);
