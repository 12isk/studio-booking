-- app-tick: every 5 minutes, POST the app's /api/cron/tick (reminders, expired-request email, studio digest).
-- The URL and the Bearer secret live in Supabase Vault, never in this file:
--   select vault.create_secret('https://<app host>', 'app_url');
--   select vault.create_secret('<same value as CRON_SECRET on Vercel>', 'cron_secret');
-- Until both secrets exist the job is a no-op, so it is safe to schedule before the first deploy.

create or replace function public.app_tick()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'app_url' limit 1;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret' limit 1;
  if coalesce(v_url, '') = '' or coalesce(v_secret, '') = '' then
    return null;
  end if;
  return net.http_post(
    url := rtrim(v_url, '/') || '/api/cron/tick',
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret, 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end;
$$;

-- Only pg_cron (postgres) runs it; nobody reaches it through the API.
revoke all on function public.app_tick() from public, anon, authenticated, service_role;

select cron.unschedule('app-tick') where exists (select 1 from cron.job where jobname = 'app-tick');
select cron.schedule('app-tick', '*/5 * * * *', 'select public.app_tick()');
