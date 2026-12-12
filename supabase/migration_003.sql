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
