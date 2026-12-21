-- Run the price job every 20 minutes during NGX trading hours
-- (Mon-Fri 09:00-16:00 Lagos time = 08:00-15:40 UTC). About 500 calls a
-- month, well inside ngnmarket's free 3,000. The function also refuses to
-- call ngnmarket more often than every 15 minutes, whoever asks.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('ngx-prices') where exists (select 1 from cron.job where jobname = 'ngx-prices');
select cron.schedule(
  'ngx-prices',
  '*/20 8-15 * * 1-5',
  $$ select net.http_post(
       url := 'https://bkjjlpdgrmjoquzrnfeq.supabase.co/functions/v1/ngx-prices',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{"source": "cron"}'::jsonb,
       timeout_milliseconds := 30000
     ) $$
);
