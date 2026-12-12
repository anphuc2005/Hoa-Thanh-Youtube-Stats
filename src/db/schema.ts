import {
  pgTable,
  uuid,
  text,
  boolean,
  bigint,
  integer,
  numeric,
  date,
  timestamp,
  jsonb,
  primaryKey,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey(),
  email: text("email").notNull().unique(),
  fullName: text("full_name").notNull(),
  avatarUrl: text("avatar_url"),
  role: text("role").notNull().default("manager"), // 'admin' | 'manager' | 'viewer'
  canViewRevenue: boolean("can_view_revenue").notNull().default(true),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const markets = pgTable("markets", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull().unique(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  color: text("color").notNull().default("#3b82f6"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const channels = pgTable(
  "channels",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    youtubeChannelId: text("youtube_channel_id").notNull().unique(),
    title: text("title").notNull(),
    searchText: text("search_text").notNull().default(""),
    avatarUrl: text("avatar_url"),
    customUrl: text("custom_url"),
    subscriberCount: bigint("subscriber_count", { mode: "number" }).notNull().default(0),
    videoCount: integer("video_count").notNull().default(0),
    totalViews: bigint("total_views", { mode: "number" }).notNull().default(0),

    status: text("status").notNull().default("Chưa Làm"),
    monetizationStatus: text("monetization_status").notNull().default("Chưa gán"),
    creationStatus: text("creation_status").notNull().default("Đã tạo kênh"),

    marketId: uuid("market_id").references(() => markets.id, { onDelete: "set null" }),
    cmsNetwork: text("cms_network"), // Displayed as "GA - CMS"
    managerId: uuid("manager_id").references(() => users.id, { onDelete: "set null" }),
    managerAssignedAt: date("manager_assigned_at"),
    managedSince: date("managed_since"),
    notes: text("notes"),
    isRunningAds: boolean("is_running_ads").notNull().default(false),

    // Channel account credentials (password & 2FA encrypted with AES-256-GCM)
    accountEmail: text("account_email"),
    encryptedAccountPassword: text("encrypted_account_password"),
    recoveryEmail: text("recovery_email"),
    encryptedTwoFactorSecret: text("encrypted_two_factor_secret"),

    subscriberCountHidden: boolean("subscriber_count_hidden").notNull().default(false),
    publicStatsUpdatedAt: timestamp("public_stats_updated_at", { withTimezone: true }),
    views28dDays: integer("views_28d_days").notNull().default(0),
    viewsEstimated: boolean("views_estimated").notNull().default(false),

    // Denormalized rollup for fast list queries across 4,000+ channels
    views28d: bigint("views_28d", { mode: "number" }).notNull().default(0),
    latestDayViews: bigint("latest_day_views", { mode: "number" }).notNull().default(0),
    latestDayDate: date("latest_day_date"),
    sparkline28d: jsonb("sparkline_28d").$type<(number | null)[]>().notNull().default([]),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),

    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("channels_status_idx").on(table.status),
    index("channels_monetization_idx").on(table.monetizationStatus),
    index("channels_manager_idx").on(table.managerId),
    index("channels_market_idx").on(table.marketId),
    index("channels_latest_views_idx").on(table.latestDayViews),
  ]
);

export const channelGoogleConnections = pgTable("channel_google_connections", {
  id: uuid("id").defaultRandom().primaryKey(),
  channelId: uuid("channel_id")
    .notNull()
    .unique()
    .references(() => channels.id, { onDelete: "cascade" }),
  googleEmail: text("google_email").notNull(),
  googleSubjectId: text("google_subject_id"),
  encryptedAccessToken: text("encrypted_access_token").notNull(),
  encryptedRefreshToken: text("encrypted_refresh_token").notNull(),
  tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scopes: text("scopes").notNull().default(""),
  status: text("status").notNull().default("connected"), // 'connected' | 'expiring_soon' | 'expired' | 'disconnected' | 'error'
  lastError: text("last_error"),
  connectedAt: timestamp("connected_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const channelDailyMetrics = pgTable(
  "channel_daily_metrics",
  {
    channelId: uuid("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    metricDate: date("metric_date").notNull(),
    views: bigint("views", { mode: "number" }).notNull().default(0),
    watchTimeMinutes: bigint("watch_time_minutes", { mode: "number" }),
    subscribersGained: integer("subscribers_gained"),
    subscribersLost: integer("subscribers_lost"),
    revenueUsd: numeric("revenue_usd", { precision: 14, scale: 4 }),
    revenueVnd: numeric("revenue_vnd", { precision: 18, scale: 2 }),
    rpmVnd: numeric("rpm_vnd", { precision: 14, scale: 2 }),
    avgViewDurationSec: integer("avg_view_duration_sec"),
    source: text("source").notNull().default("data_api_snapshot"), // analytics_api_v2 | analytics_api_basic | public_snapshot_v2 (legacy rows retained)
  },
  (table) => [
    primaryKey({ columns: [table.channelId, table.metricDate] }),
    index("daily_metrics_date_idx").on(table.metricDate),
  ]
);

export const channelVideos = pgTable(
  "channel_videos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    youtubeVideoId: text("youtube_video_id").notNull(),
    title: text("title").notNull(),
    thumbnailUrl: text("thumbnail_url"),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
    viewCount: bigint("view_count", { mode: "number" }).notNull().default(0),
    likeCount: bigint("like_count", { mode: "number" }).notNull().default(0),
    commentCount: bigint("comment_count", { mode: "number" }).notNull().default(0),
    durationSec: integer("duration_sec").notNull().default(0),
    syncedAt: timestamp("synced_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("channel_video_unique_idx").on(table.channelId, table.youtubeVideoId),
    index("channel_video_published_idx").on(table.channelId, table.publishedAt),
  ]
);

export const channelAuditLogs = pgTable(
  "channel_audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    changes: jsonb("changes").$type<Record<string, { from: unknown; to: unknown }>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("audit_logs_channel_idx").on(table.channelId, table.createdAt)]
);

export const exchangeRates = pgTable("exchange_rates", {
  rateDate: date("rate_date").primaryKey(),
  usdToVnd: numeric("usd_to_vnd", { precision: 12, scale: 2 }).notNull(),
  source: text("source").notNull().default("auto"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<Record<string, unknown>>().notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const syncLogs = pgTable(
  "sync_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    channelId: uuid("channel_id").references(() => channels.id, { onDelete: "cascade" }),
    syncType: text("sync_type").notNull(), // 'manual' | 'cron_data' | 'cron_analytics' | 'backfill'
    status: text("status").notNull(), // 'success' | 'error'
    message: text("message"),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [index("sync_logs_started_idx").on(table.startedAt), index("sync_logs_channel_started_idx").on(table.channelId, table.startedAt)]
);

// First and last public observations per reporting day; no invented backfill.
export const channelPublicSnapshots = pgTable("channel_public_snapshots", {
  channelId: uuid("channel_id").notNull().references(() => channels.id, { onDelete: "cascade" }),
  metricDate: date("metric_date").notNull(),
  firstObservedAt: timestamp("first_observed_at", { withTimezone: true }).notNull(),
  observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
  firstTotalViews: bigint("first_total_views", { mode: "number" }).notNull(),
  totalViews: bigint("total_views", { mode: "number" }).notNull(),
  firstSubscribers: bigint("first_subscribers", { mode: "number" }),
  subscribers: bigint("subscribers", { mode: "number" }),
}, table => [primaryKey({ columns: [table.channelId, table.metricDate] })]);
