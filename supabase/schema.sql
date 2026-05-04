-- VERA Protocol — Supabase Database Schema
-- Run this in your Supabase project's SQL Editor
-- Go to Supabase Dashboard → SQL Editor → New Query → Paste this → Run

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- ─────────────────────────────────────────────────────────────────────
-- API KEYS TABLE
-- Stores API keys (hashed, never plaintext)
-- ─────────────────────────────────────────────────────────────────────
create table public.api_keys (
  id            uuid primary key default uuid_generate_v4(),
  user_id       uuid references auth.users(id) on delete cascade not null,
  name          text not null,                          -- human label: "Production", "Reddit Bot"
  key_prefix    text not null,                          -- display: "pk_live_"
  key_hash      text not null unique,                   -- SHA-256 hash of full key (never plaintext)
  last_used_at  timestamptz,
  created_at    timestamptz default now(),
  revoked_at    timestamptz,                            -- null = active, set to timestamp when revoked
  is_active     boolean generated always as (revoked_at is null) stored
);

-- ─────────────────────────────────────────────────────────────────────
-- VERIFICATIONS TABLE
-- Log of every VERA handshake (for analytics & audit trail)
-- ─────────────────────────────────────────────────────────────────────
create table public.verifications (
  id              uuid primary key default uuid_generate_v4(),
  api_key_id      uuid references public.api_keys(id) on delete set null,
  user_id         uuid references auth.users(id) on delete set null,
  session_id      text not null,                        -- unique session ID from /v1/challenge
  status          text not null check (status in ('VERIFIED', 'FAILED', 'CANCELLED')),
  attestation     text,                                 -- attestation type: 'self', 'packed', 'tpm', etc.
  credential_id   text,                                 -- truncated credential ID (no PII)
  error_code      text,                                 -- error reason if FAILED
  created_at      timestamptz default now()
);

-- ─────────────────────────────────────────────────────────────────────
-- USAGE EVENTS TABLE
-- Granular events for dashboard analytics
-- ─────────────────────────────────────────────────────────────────────
create table public.usage_events (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid references auth.users(id) on delete cascade,
  api_key_id  uuid references public.api_keys(id) on delete set null,
  event_type  text not null,                            -- 'verification', 'key_created', 'key_revoked'
  metadata    jsonb,                                    -- extra data as JSON
  created_at  timestamptz default now()
);

-- ─────────────────────────────────────────────────────────────────────
-- ROW LEVEL SECURITY
-- Users can only access their own data
-- ─────────────────────────────────────────────────────────────────────

alter table public.api_keys      enable row level security;
alter table public.verifications enable row level security;
alter table public.usage_events  enable row level security;

create policy "Users own their api keys"
  on public.api_keys for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users own their verifications"
  on public.verifications for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users own their usage events"
  on public.usage_events for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────────────────────
-- INDEXES
-- Optimize common queries
-- ─────────────────────────────────────────────────────────────────────

create index idx_api_keys_user_id on public.api_keys(user_id);
create index idx_api_keys_hash on public.api_keys(key_hash);
create index idx_verifications_user_id on public.verifications(user_id, created_at desc);
create index idx_verifications_api_key_id on public.verifications(api_key_id, created_at desc);
create index idx_usage_events_user_id on public.usage_events(user_id, created_at desc);

-- ─────────────────────────────────────────────────────────────────────
-- AUTHENTICATION CONFIGURATION
-- ─────────────────────────────────────────────────────────────────────
-- Go to Supabase Dashboard → Authentication → Providers
-- Enable: Email (built-in)
-- Magic Link: enable it
-- Email Confirmations: disable it (for faster signup)
--
-- Custom Email Template (optional, improves UX):
--   Go to: Email Templates → Magic Link
--   Subject: "Your VERA Developer Console sign-in link"
--   Body: Keep default but change button text to "Access Developer Console"
