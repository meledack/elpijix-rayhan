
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


grant usage on schema public to anon, authenticated;
grant select, insert, delete on public.elpg_snapshots to anon, authenticated;
