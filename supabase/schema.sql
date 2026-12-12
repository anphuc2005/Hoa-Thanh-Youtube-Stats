-- Supabase / PostgreSQL Initialization Script (Clean Schema v2)
-- Dùng khi khởi tạo mới hoàn toàn trên Supabase SQL Editor.
-- Nếu DB đã tồn tại từ v1, hãy chạy file `supabase/migration_002.sql` thay vì file này.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "unaccent";

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL,
  avatar_url text,
  role text NOT NULL DEFAULT 'manager',
  can_view_revenue boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS markets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  description text,
  color text NOT NULL DEFAULT '#3b82f6',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  youtube_channel_id text NOT NULL UNIQUE,
  title text NOT NULL,
  search_text text NOT NULL DEFAULT '',
  avatar_url text,
  custom_url text,
  subscriber_count bigint NOT NULL DEFAULT 0,
  video_count integer NOT NULL DEFAULT 0,
  total_views bigint NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'Chưa Làm',
  monetization_status text NOT NULL DEFAULT 'Chưa gán',
  creation_status text NOT NULL DEFAULT 'Đã tạo kênh',
  market_id uuid REFERENCES markets(id) ON DELETE SET NULL,
  cms_network text,
  manager_id uuid REFERENCES users(id) ON DELETE SET NULL,
  manager_assigned_at date,
  managed_since date,
  notes text,
  is_running_ads boolean NOT NULL DEFAULT false,
  account_email text,
  encrypted_account_password text,
  recovery_email text,
  encrypted_two_factor_secret text,
  views_28d bigint NOT NULL DEFAULT 0,
  latest_day_views bigint NOT NULL DEFAULT 0,
  latest_day_date date,
  sparkline_28d jsonb NOT NULL DEFAULT '[]'::jsonb,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS channels_status_idx ON channels(status);
CREATE INDEX IF NOT EXISTS channels_monetization_idx ON channels(monetization_status);
CREATE INDEX IF NOT EXISTS channels_manager_idx ON channels(manager_id);
CREATE INDEX IF NOT EXISTS channels_market_idx ON channels(market_id);
CREATE INDEX IF NOT EXISTS channels_latest_views_idx ON channels(latest_day_views);

CREATE TABLE IF NOT EXISTS channel_google_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL UNIQUE REFERENCES channels(id) ON DELETE CASCADE,
  google_email text NOT NULL,
  google_subject_id text,
  encrypted_access_token text NOT NULL,
  encrypted_refresh_token text NOT NULL,
  token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scopes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'connected',
  last_error text,
  connected_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS channel_daily_metrics (
  channel_id uuid NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  metric_date date NOT NULL,
  views bigint NOT NULL DEFAULT 0,
  watch_time_minutes bigint NOT NULL DEFAULT 0,
  subscribers_gained integer NOT NULL DEFAULT 0,
  subscribers_lost integer NOT NULL DEFAULT 0,
  revenue_usd numeric(14, 4) NOT NULL DEFAULT 0,
  revenue_vnd numeric(18, 2) NOT NULL DEFAULT 0,
  rpm_vnd numeric(14, 2) NOT NULL DEFAULT 0,
  avg_view_duration_sec integer NOT NULL DEFAULT 0,
  source text NOT NULL DEFAULT 'data_api_snapshot',
  PRIMARY KEY (channel_id, metric_date)
);

CREATE INDEX IF NOT EXISTS daily_metrics_date_idx ON channel_daily_metrics(metric_date);

CREATE TABLE IF NOT EXISTS channel_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  youtube_video_id text NOT NULL,
  title text NOT NULL,
  thumbnail_url text,
  published_at timestamptz NOT NULL,
  view_count bigint NOT NULL DEFAULT 0,
  like_count bigint NOT NULL DEFAULT 0,
  comment_count bigint NOT NULL DEFAULT 0,
  duration_sec integer NOT NULL DEFAULT 0,
  synced_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS channel_video_unique_idx ON channel_videos(channel_id, youtube_video_id);
CREATE INDEX IF NOT EXISTS channel_video_published_idx ON channel_videos(channel_id, published_at);

CREATE TABLE IF NOT EXISTS channel_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  changes jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_logs_channel_idx ON channel_audit_logs(channel_id, created_at);

CREATE TABLE IF NOT EXISTS exchange_rates (
  rate_date date PRIMARY KEY,
  usd_to_vnd numeric(12, 2) NOT NULL,
  source text NOT NULL DEFAULT 'auto',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sync_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid REFERENCES channels(id) ON DELETE CASCADE,
  sync_type text NOT NULL,
  status text NOT NULL,
  message text,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE INDEX IF NOT EXISTS sync_logs_started_idx ON sync_logs(started_at);

-- Migration 003: public observations and explicit metric availability.
-- Additive/idempotent. Old metric rows are retained for audit but excluded from new reports.
BEGIN;
ALTER TABLE channels
  ADD COLUMN IF NOT EXISTS subscriber_count_hidden boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS public_stats_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS views_28d_days integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS views_estimated boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS channel_public_snapshots (
  channel_id uuid NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  metric_date date NOT NULL,
  first_observed_at timestamptz NOT NULL,
  observed_at timestamptz NOT NULL,
  first_total_views bigint NOT NULL,
  total_views bigint NOT NULL,
  first_subscribers bigint,
  subscribers bigint,
  PRIMARY KEY (channel_id, metric_date)
);
ALTER TABLE channel_public_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE channel_daily_metrics ALTER COLUMN watch_time_minutes DROP NOT NULL, ALTER COLUMN watch_time_minutes DROP DEFAULT;
ALTER TABLE channel_daily_metrics ALTER COLUMN subscribers_gained DROP NOT NULL, ALTER COLUMN subscribers_gained DROP DEFAULT;
ALTER TABLE channel_daily_metrics ALTER COLUMN subscribers_lost DROP NOT NULL, ALTER COLUMN subscribers_lost DROP DEFAULT;
ALTER TABLE channel_daily_metrics ALTER COLUMN revenue_usd DROP NOT NULL, ALTER COLUMN revenue_usd DROP DEFAULT;
ALTER TABLE channel_daily_metrics ALTER COLUMN revenue_vnd DROP NOT NULL, ALTER COLUMN revenue_vnd DROP DEFAULT;
ALTER TABLE channel_daily_metrics ALTER COLUMN rpm_vnd DROP NOT NULL, ALTER COLUMN rpm_vnd DROP DEFAULT;
ALTER TABLE channel_daily_metrics ALTER COLUMN avg_view_duration_sec DROP NOT NULL, ALTER COLUMN avg_view_duration_sec DROP DEFAULT;
CREATE INDEX IF NOT EXISTS sync_logs_channel_started_idx ON sync_logs(channel_id, started_at);
COMMIT;
