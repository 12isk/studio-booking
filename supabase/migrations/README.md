Applied to Supabase project `studio-booking` (mvkwmutuwdlaefspuguq) on 2026-12-15 through the Supabase MCP, in filename order.

`v3_manual_confirm` schedules the pg_cron job `expire-holds` (every minute, plain SQL `select public.expire_holds()`), so holds expire without the app URL.

Not applied on purpose: the pg_cron job that calls `/api/cron/tick` every minute. Add it in week 3 once the app has a URL:

```sql
select vault.create_secret('<long random string>', 'cron_secret');
select cron.schedule('app-tick', '* * * * *', $cron$
  select net.http_post(
    url := 'https://app.<domain>/api/cron/tick',
    headers := jsonb_build_object('Content-Type','application/json',
      'Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb);
$cron$);
```
