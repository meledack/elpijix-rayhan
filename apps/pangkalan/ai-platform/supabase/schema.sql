-- E-LPG Rayhan AI - Supabase snapshot schema
--
-- Run this once in the Supabase SQL Editor (Dashboard -> SQL Editor -> New query),
-- then set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in frontend/.env.local.
--
-- Each row is a JSON snapshot of the demo workspace (dashboard, transactions,
-- goals, budgets, recurring rules, notes, payments) produced by the browser and
-- inserted through the anon key. The anon key is public by design; the policy
-- below is intentionally scoped to the demo owner key format only.

create extension if not exists "pgcrypto";

create table if not exists public.elpg_snapshots (
  id          uuid primary key default gen_random_uuid(),
  owner_key   text        not null,
  payload     jsonb       not null,
  version     integer     not null default 1,
  created_at  timestamptz not null default timezone('utc', now())
);

comment on table  public.elpg_snapshots is 'E-LPG Rayhan AI cloud backup snapshots';
comment on column public.elpg_snapshots.owner_key is 'Client-scoped owner key, e.g. elpg-user-1';
comment on column public.elpg_snapshots.payload is 'Full JSON backup bundle (schema_version 1)';

create index if not exists elpg_snapshots_owner_created_idx
  on public.elpg_snapshots (owner_key, created_at desc);

-- Keep at most the newest 20 snapshots per owner.
create or replace function public.elpg_trim_snapshots()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.elpg_snapshots
  where owner_key = new.owner_key
    and id not in (
      select id
      from public.elpg_snapshots
      where owner_key = new.owner_key
      order by created_at desc
      limit 20
    );
  return new;
end;
$$;

drop trigger if exists elpg_snapshots_trim on public.elpg_snapshots;
create trigger elpg_snapshots_trim
  after insert on public.elpg_snapshots
  for each row execute function public.elpg_trim_snapshots();

alter table public.elpg_snapshots enable row level security;

-- Demo policy: the browser talks to Supabase with the anon key and stores data
-- only under its own owner key. For production, replace these policies with
-- auth.uid()-based rules or route writes through the FastAPI backend using the
-- service role key.
drop policy if exists "elpg snapshots read"   on public.elpg_snapshots;
drop policy if exists "elpg snapshots insert" on public.elpg_snapshots;
drop policy if exists "elpg snapshots delete" on public.elpg_snapshots;

create policy "elpg snapshots read"
  on public.elpg_snapshots
  for select
  to anon, authenticated
  using (owner_key like 'elpg-user-%');

create policy "elpg snapshots insert"
  on public.elpg_snapshots
  for insert
  to anon, authenticated
  with check (owner_key like 'elpg-user-%');

create policy "elpg snapshots delete"
  on public.elpg_snapshots
  for delete
  to anon, authenticated
  using (owner_key like 'elpg-user-%');

-- Snapshots are immutable: no update policy is granted on purpose.

grant usage on schema public to anon, authenticated;
grant select, insert, delete on public.elpg_snapshots to anon, authenticated;
