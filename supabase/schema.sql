-- ============================================================================
-- TradeLog Database Schema, Indexes, RLS Policies & Storage Bucket
-- Idempotent: safe to re-run in the Supabase SQL Editor
-- ============================================================================

create extension if not exists pgcrypto;

-- Hardened updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 1. ACCOUNTS
-- ============================================================================
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null,
  type text not null check (type in ('demo', 'live')),
  broker text not null default 'Exness',
  starting_balance numeric(14, 2) not null default 0,
  currency text not null default 'USD',
  is_archived boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists accounts_user_id_idx on public.accounts (user_id);

alter table public.accounts enable row level security;

drop policy if exists "accounts_select_own" on public.accounts;
create policy "accounts_select_own"
  on public.accounts for select
  using (auth.uid() = user_id);

drop policy if exists "accounts_insert_own" on public.accounts;
create policy "accounts_insert_own"
  on public.accounts for insert
  with check (auth.uid() = user_id);

drop policy if exists "accounts_update_own" on public.accounts;
create policy "accounts_update_own"
  on public.accounts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "accounts_delete_own" on public.accounts;
create policy "accounts_delete_own"
  on public.accounts for delete
  using (auth.uid() = user_id);

-- ============================================================================
-- 2. TRADES
-- ============================================================================
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  account_id uuid not null references public.accounts(id) on delete restrict,

  -- Core execution details
  symbol text not null,
  direction text not null check (direction in ('buy', 'sell')),
  lot_size numeric(10, 4) not null check (lot_size > 0),
  open_time timestamptz not null,
  close_time timestamptz,
  entry_price numeric(16, 6) not null,
  exit_price numeric(16, 6),
  stop_loss numeric(16, 6),
  take_profit numeric(16, 6),

  -- P&L & Risk metrics
  pnl_usd numeric(14, 2),
  sl_pips numeric(10, 2),
  tp_pips numeric(10, 2),
  risk_usd numeric(14, 2),
  r_multiple numeric(10, 4),

  -- System & Market Context (nullable for CSV imports; required in manual form)
  session text check (session in ('Asia', 'London', 'New York')),
  htf_bias text check (htf_bias in ('bullish', 'bearish')),
  bias_flip_recent boolean not null default false,
  entry_type text check (entry_type is null or char_length(trim(entry_type)) > 0),
  zone_correct boolean not null default false,
  liquidity_target boolean not null default false,

  -- Trade Management
  be_hit boolean not null default false,
  partial_taken boolean not null default false,
  reached_tp_after_exit boolean not null default false,

  -- Checklist & Discipline
  checklist_passed boolean not null default false,
  checklist_items jsonb not null default '{}'::jsonb,
  followed_plan boolean not null default false,

  -- Psychology & Review
  mental_state_before smallint check (mental_state_before between 1 and 5),
  emotion_tags_before text[] not null default '{}',
  emotion_tags_after text[] not null default '{}',
  what_i_felt_during text,
  mistake_tags text[] not null default '{}',
  mistake_explanation text,
  lesson_learned text,
  notes text,

  -- Metadata (sample data marker + CSV duplicate prevention)
  is_sample boolean not null default false,
  import_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists trades_user_open_time_idx on public.trades (user_id, open_time desc);
create index if not exists trades_user_account_open_idx on public.trades (user_id, account_id, open_time desc);
create index if not exists trades_user_account_close_idx
  on public.trades (user_id, account_id, close_time desc)
  where close_time is not null;
create index if not exists trades_user_symbol_idx on public.trades (user_id, symbol);
create index if not exists trades_user_entry_type_idx on public.trades (user_id, entry_type);
create index if not exists trades_user_session_idx on public.trades (user_id, session);
create index if not exists trades_user_bias_idx on public.trades (user_id, htf_bias);
create index if not exists trades_mistake_tags_gin_idx on public.trades using gin (mistake_tags);
create index if not exists trades_emotion_before_gin_idx on public.trades using gin (emotion_tags_before);
create index if not exists trades_emotion_after_gin_idx on public.trades using gin (emotion_tags_after);
create unique index if not exists trades_user_import_hash_uidx
  on public.trades (user_id, import_hash)
  where import_hash is not null;

drop trigger if exists trades_set_updated_at on public.trades;
create trigger trades_set_updated_at
  before update on public.trades
  for each row execute function public.set_updated_at();

alter table public.trades enable row level security;

drop policy if exists "trades_select_own" on public.trades;
create policy "trades_select_own"
  on public.trades for select
  using (auth.uid() = user_id);

drop policy if exists "trades_insert_own" on public.trades;
create policy "trades_insert_own"
  on public.trades for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.accounts a
      where a.id = account_id and a.user_id = auth.uid()
    )
  );

drop policy if exists "trades_update_own" on public.trades;
create policy "trades_update_own"
  on public.trades for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.accounts a
      where a.id = account_id and a.user_id = auth.uid()
    )
  );

drop policy if exists "trades_delete_own" on public.trades;
create policy "trades_delete_own"
  on public.trades for delete
  using (auth.uid() = user_id);

-- ============================================================================
-- 3. TRADE SCREENSHOTS
-- ============================================================================
create table if not exists public.trade_screenshots (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.trades(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  storage_path text not null,
  label text not null default 'Other' check (label in ('4H bias', '15M structure', 'Entry', 'Exit', 'Other')),
  caption text,
  file_size_bytes integer check (file_size_bytes >= 0),
  created_at timestamptz not null default now()
);

create index if not exists trade_screenshots_trade_id_idx on public.trade_screenshots (trade_id);
create index if not exists trade_screenshots_user_id_idx on public.trade_screenshots (user_id);

alter table public.trade_screenshots enable row level security;

drop policy if exists "trade_screenshots_select_own" on public.trade_screenshots;
create policy "trade_screenshots_select_own"
  on public.trade_screenshots for select
  using (auth.uid() = user_id);

drop policy if exists "trade_screenshots_insert_own" on public.trade_screenshots;
create policy "trade_screenshots_insert_own"
  on public.trade_screenshots for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.trades t
      where t.id = trade_id and t.user_id = auth.uid()
    )
  );

drop policy if exists "trade_screenshots_update_own" on public.trade_screenshots;
create policy "trade_screenshots_update_own"
  on public.trade_screenshots for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.trades t
      where t.id = trade_id and t.user_id = auth.uid()
    )
  );

drop policy if exists "trade_screenshots_delete_own" on public.trade_screenshots;
create policy "trade_screenshots_delete_own"
  on public.trade_screenshots for delete
  using (auth.uid() = user_id);

-- ============================================================================
-- 4. DAILY REVIEWS
-- ============================================================================
create table if not exists public.daily_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  date date not null,
  market_condition text not null check (market_condition in ('trending', 'ranging', 'news')),
  what_went_well text,
  what_to_improve text,
  followed_rules_score smallint check (followed_rules_score between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

create index if not exists daily_reviews_user_date_idx on public.daily_reviews (user_id, date desc);

drop trigger if exists daily_reviews_set_updated_at on public.daily_reviews;
create trigger daily_reviews_set_updated_at
  before update on public.daily_reviews
  for each row execute function public.set_updated_at();

alter table public.daily_reviews enable row level security;

drop policy if exists "daily_reviews_select_own" on public.daily_reviews;
create policy "daily_reviews_select_own"
  on public.daily_reviews for select
  using (auth.uid() = user_id);

drop policy if exists "daily_reviews_insert_own" on public.daily_reviews;
create policy "daily_reviews_insert_own"
  on public.daily_reviews for insert
  with check (auth.uid() = user_id);

drop policy if exists "daily_reviews_update_own" on public.daily_reviews;
create policy "daily_reviews_update_own"
  on public.daily_reviews for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "daily_reviews_delete_own" on public.daily_reviews;
create policy "daily_reviews_delete_own"
  on public.daily_reviews for delete
  using (auth.uid() = user_id);

-- ============================================================================
-- 5. WEAKNESSES
-- ============================================================================
create table if not exists public.weaknesses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null,
  description text,
  trigger text,
  first_noticed_date date not null default current_date,
  status text not null default 'active' check (status in ('active', 'improving', 'fixed')),
  linked_mistake_tag text,
  action_plan text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists weaknesses_user_status_idx on public.weaknesses (user_id, status);

drop trigger if exists weaknesses_set_updated_at on public.weaknesses;
create trigger weaknesses_set_updated_at
  before update on public.weaknesses
  for each row execute function public.set_updated_at();

alter table public.weaknesses enable row level security;

drop policy if exists "weaknesses_select_own" on public.weaknesses;
create policy "weaknesses_select_own"
  on public.weaknesses for select
  using (auth.uid() = user_id);

drop policy if exists "weaknesses_insert_own" on public.weaknesses;
create policy "weaknesses_insert_own"
  on public.weaknesses for insert
  with check (auth.uid() = user_id);

drop policy if exists "weaknesses_update_own" on public.weaknesses;
create policy "weaknesses_update_own"
  on public.weaknesses for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "weaknesses_delete_own" on public.weaknesses;
create policy "weaknesses_delete_own"
  on public.weaknesses for delete
  using (auth.uid() = user_id);

-- ============================================================================
-- 6. JOURNAL ENTRIES
-- ============================================================================
create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  date date not null default current_date,
  title text not null,
  body text not null default '',
  mood smallint check (mood between 1 and 5),
  type text not null default 'general' check (
    type in (
      'general',
      'weekly reflection',
      'after a big win',
      'after a big loss',
      'pre-live-trading commitment'
    )
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists journal_entries_user_date_idx on public.journal_entries (user_id, date desc);

drop trigger if exists journal_entries_set_updated_at on public.journal_entries;
create trigger journal_entries_set_updated_at
  before update on public.journal_entries
  for each row execute function public.set_updated_at();

alter table public.journal_entries enable row level security;

drop policy if exists "journal_entries_select_own" on public.journal_entries;
create policy "journal_entries_select_own"
  on public.journal_entries for select
  using (auth.uid() = user_id);

drop policy if exists "journal_entries_insert_own" on public.journal_entries;
create policy "journal_entries_insert_own"
  on public.journal_entries for insert
  with check (auth.uid() = user_id);

drop policy if exists "journal_entries_update_own" on public.journal_entries;
create policy "journal_entries_update_own"
  on public.journal_entries for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "journal_entries_delete_own" on public.journal_entries;
create policy "journal_entries_delete_own"
  on public.journal_entries for delete
  using (auth.uid() = user_id);

-- ============================================================================
-- 7. RULES TO REMEMBER
-- ============================================================================
create table if not exists public.rules_to_remember (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  rule_text text not null,
  source text,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists rules_to_remember_user_active_idx
  on public.rules_to_remember (user_id, active, sort_order, created_at desc);

alter table public.rules_to_remember enable row level security;

drop policy if exists "rules_to_remember_select_own" on public.rules_to_remember;
create policy "rules_to_remember_select_own"
  on public.rules_to_remember for select
  using (auth.uid() = user_id);

drop policy if exists "rules_to_remember_insert_own" on public.rules_to_remember;
create policy "rules_to_remember_insert_own"
  on public.rules_to_remember for insert
  with check (auth.uid() = user_id);

drop policy if exists "rules_to_remember_update_own" on public.rules_to_remember;
create policy "rules_to_remember_update_own"
  on public.rules_to_remember for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "rules_to_remember_delete_own" on public.rules_to_remember;
create policy "rules_to_remember_delete_own"
  on public.rules_to_remember for delete
  using (auth.uid() = user_id);

-- ============================================================================
-- 8. USER SETTINGS + AUTO-CREATE ON SIGNUP
-- ============================================================================
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  max_risk_per_trade_usd numeric(14, 2) not null default 50,
  max_daily_loss_usd numeric(14, 2) not null default 100,
  max_trades_per_day integer not null default 3 check (max_trades_per_day > 0),
  timezone text not null default 'Africa/Nairobi' check (char_length(trim(timezone)) > 0),
  breakeven_threshold_usd numeric(10, 2) not null default 0.50 check (breakeven_threshold_usd >= 0),
  pip_size_per_symbol jsonb not null default '{"XAUUSD": 0.1, "EURUSD": 0.0001, "GBPAUD": 0.0001}'::jsonb,
  custom_mistake_tags text[] not null default array[
    'early entry',
    'moved SL',
    'closed too early',
    'held too long',
    'revenge trade',
    'FOMO entry',
    'oversized lot',
    'ignored 4H bias',
    'traded in range',
    're-entered right after a close',
    'skipped checklist'
  ]::text[],
  custom_entry_types text[] not null default array[
    'FVG',
    'Breaker Block',
    'Order Block',
    'Supply-Demand',
    'Other'
  ]::text[],
  custom_checklist_items jsonb not null default '[
    {"key": "htf_bias_confirmed", "label": "4H bias confirmed"},
    {"key": "m15_bos", "label": "15M Break of Structure (BOS)"},
    {"key": "zone_premium_discount", "label": "Zone in premium (sell) / discount (buy)"},
    {"key": "not_ranging", "label": "Not a ranging market"},
    {"key": "sl_at_invalidation", "label": "SL placed at structural invalidation"}
  ]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists user_settings_set_updated_at on public.user_settings;
create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

alter table public.user_settings enable row level security;

drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own"
  on public.user_settings for select
  using (auth.uid() = user_id);

drop policy if exists "user_settings_insert_own" on public.user_settings;
create policy "user_settings_insert_own"
  on public.user_settings for insert
  with check (auth.uid() = user_id);

drop policy if exists "user_settings_update_own" on public.user_settings;
create policy "user_settings_update_own"
  on public.user_settings for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_settings_delete_own" on public.user_settings;
create policy "user_settings_delete_own"
  on public.user_settings for delete
  using (auth.uid() = user_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_settings (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 9. PRIVATE STORAGE BUCKET: trade-screenshots
-- Path convention: {user_id}/{trade_id}/{filename}
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'trade-screenshots',
  'trade-screenshots',
  false,
  5242880, -- 5 MB max per file
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "trade_screenshots_storage_select" on storage.objects;
create policy "trade_screenshots_storage_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'trade-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "trade_screenshots_storage_insert" on storage.objects;
create policy "trade_screenshots_storage_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'trade-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "trade_screenshots_storage_update" on storage.objects;
create policy "trade_screenshots_storage_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'trade-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'trade-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "trade_screenshots_storage_delete" on storage.objects;
create policy "trade_screenshots_storage_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'trade-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
