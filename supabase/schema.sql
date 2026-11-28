-- ============================================================
-- ChartFlow Pro — per-user workspace schema
-- Run this once in Supabase Dashboard → SQL Editor → New query.
-- ============================================================

create extension if not exists pgcrypto;

-- One saved layout per user + symbol (drawings, indicators, timeframe…)
create table if not exists public.chart_layouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  symbol text not null,
  timeframe text not null default '1h',
  chart_type text not null default 'candlestick',
  indicators jsonb not null default '[]'::jsonb,
  drawings jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, symbol)
);

create index if not exists chart_layouts_user_idx
  on public.chart_layouts (user_id);

-- One workspace row per user (watchlists, future preferences)
create table if not exists public.user_workspaces (
  user_id uuid primary key references auth.users (id) on delete cascade,
  watchlist jsonb not null default '[]'::jsonb,
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Row Level Security: every user can only touch their own rows
-- ------------------------------------------------------------
alter table public.chart_layouts enable row level security;
alter table public.user_workspaces enable row level security;

drop policy if exists "chart_layouts_select_own" on public.chart_layouts;
create policy "chart_layouts_select_own"
  on public.chart_layouts for select
  using (auth.uid() = user_id);

drop policy if exists "chart_layouts_insert_own" on public.chart_layouts;
create policy "chart_layouts_insert_own"
  on public.chart_layouts for insert
  with check (auth.uid() = user_id);

drop policy if exists "chart_layouts_update_own" on public.chart_layouts;
create policy "chart_layouts_update_own"
  on public.chart_layouts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "chart_layouts_delete_own" on public.chart_layouts;
create policy "chart_layouts_delete_own"
  on public.chart_layouts for delete
  using (auth.uid() = user_id);

drop policy if exists "user_workspaces_select_own" on public.user_workspaces;
create policy "user_workspaces_select_own"
  on public.user_workspaces for select
  using (auth.uid() = user_id);

drop policy if exists "user_workspaces_insert_own" on public.user_workspaces;
create policy "user_workspaces_insert_own"
  on public.user_workspaces for insert
  with check (auth.uid() = user_id);

drop policy if exists "user_workspaces_update_own" on public.user_workspaces;
create policy "user_workspaces_update_own"
  on public.user_workspaces for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_workspaces_delete_own" on public.user_workspaces;
create policy "user_workspaces_delete_own"
  on public.user_workspaces for delete
  using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- updated_at trigger
-- ------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists chart_layouts_set_updated_at on public.chart_layouts;
create trigger chart_layouts_set_updated_at
  before update on public.chart_layouts
  for each row execute function public.set_updated_at();

drop trigger if exists user_workspaces_set_updated_at on public.user_workspaces;
create trigger user_workspaces_set_updated_at
  before update on public.user_workspaces
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- API permissions (RLS still decides which rows are visible)
-- ------------------------------------------------------------
grant select, insert, update, delete on public.chart_layouts to authenticated;
grant select, insert, update, delete on public.user_workspaces to authenticated;
