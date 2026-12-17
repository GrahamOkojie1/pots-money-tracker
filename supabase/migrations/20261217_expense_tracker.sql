-- Expense tracker: one table, private per login.
-- Everything (settings, pots, pot moves, payslips, expenses, challenge ticks)
-- is a record with a kind and a JSON body. Row level security means each
-- login can only ever read or change its own rows. Anonymous (guest) logins
-- get no access at all, even to rows of their own.

create table if not exists public.et_records (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  kind       text        not null,
  data       jsonb       not null default '{}'::jsonb,
  deleted    boolean     not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists et_records_user_updated_idx
  on public.et_records (user_id, updated_at);

-- Server clock stamps every write, so devices can ask "what changed since X".
create or replace function public.et_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists et_records_touch on public.et_records;
create trigger et_records_touch
  before insert or update on public.et_records
  for each row execute function public.et_touch();

alter table public.et_records enable row level security;

drop policy if exists "et own rows select" on public.et_records;
drop policy if exists "et own rows insert" on public.et_records;
drop policy if exists "et own rows update" on public.et_records;
drop policy if exists "et own rows delete" on public.et_records;

create policy "et own rows select" on public.et_records
  for select to authenticated using (user_id = (select auth.uid()) and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false));
create policy "et own rows insert" on public.et_records
  for insert to authenticated with check (user_id = (select auth.uid()) and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false));
create policy "et own rows update" on public.et_records
  for update to authenticated using (user_id = (select auth.uid()) and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)) with check (user_id = (select auth.uid()) and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false));
create policy "et own rows delete" on public.et_records
  for delete to authenticated using (user_id = (select auth.uid()) and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false));

revoke all on public.et_records from anon;
grant select, insert, update, delete on public.et_records to authenticated;
