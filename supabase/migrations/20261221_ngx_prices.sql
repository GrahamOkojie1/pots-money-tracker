-- Live NGX share prices for the Naira app.
-- A scheduled job (pg_cron -> edge function ngx-prices) copies the latest NGX
-- prices from ngnmarket.com into ng_prices. The API key lives only in the
-- edge function's secrets (NGNMARKET_API_KEY), never in the app or the repo.
-- Signed-in (non-guest) users can read the prices; only the server writes.

create table if not exists public.ng_prices (
  symbol       text        primary key,
  name         text,
  price        numeric     not null,
  prev_close   numeric,
  change_pct   numeric,
  last_updated timestamptz,
  fetched_at   timestamptz not null default now()
);

-- One row: when the job last ran and how it went (shown in the app).
create table if not exists public.ng_price_status (
  id              int         primary key default 1 check (id = 1),
  ran_at          timestamptz,
  ok              boolean     not null default false,
  count           int         not null default 0,
  note            text,
  calls_remaining int
);
insert into public.ng_price_status (id) values (1) on conflict do nothing;

alter table public.ng_prices enable row level security;
alter table public.ng_price_status enable row level security;

drop policy if exists "ng prices read" on public.ng_prices;
create policy "ng prices read" on public.ng_prices
  for select to authenticated using (not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false));
drop policy if exists "ng price status read" on public.ng_price_status;
create policy "ng price status read" on public.ng_price_status
  for select to authenticated using (not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false));

revoke all on public.ng_prices, public.ng_price_status from anon, authenticated;
grant select on public.ng_prices, public.ng_price_status to authenticated;
-- The price job writes with the service role; new tables no longer grant it by default.
grant select, insert, update, delete on public.ng_prices, public.ng_price_status to service_role;
