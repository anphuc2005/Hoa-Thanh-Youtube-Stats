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
    ownershipType: text("ownership_type").notNull().default("Chưa gán"),

    marketId: uuid("market_id").references(() => markets.id, { onDelete: "set null" }),
    cmsNetwork: text("cms_network"),
    managerId: uuid("manager_id").references(() => users.id, { onDelete: "set null" }),
    managerRole: text("manager_role"),
    managerAssignedAt: date("manager_assigned_at"),
    partnerName: text("partner_name"),
    managedSince: date("managed_since"),
    driveUrl: text("drive_url"),
    canvaUrl: text("canva_url"),
    notes: text("notes"),
    isRunningAds: boolean("is_running_ads").notNull().default(false),

    // Denormalized rollup for fast list queries across 4,000+ channels
    views28d: bigint("views_28d", { mode: "number" }).notNull().default(0),
    latestDayViews: bigint("latest_day_views", { mode: "number" }).notNull().default(0),
    latestDayDate: date("latest_day_date"),
    sparkline28d: jsonb("sparkline_28d").$type<number[]>().notNull().default([]),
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
    watchTimeMinutes: bigint("watch_time_minutes", { mode: "number" }).notNull().default(0),
    subscribersGained: integer("subscribers_gained").notNull().default(0),
    subscribersLost: integer("subscribers_lost").notNull().default(0),
    revenueUsd: numeric("revenue_usd", { precision: 14, scale: 4 }).notNull().default("0"),
    revenueVnd: numeric("revenue_vnd", { precision: 18, scale: 2 }).notNull().default("0"),
    rpmVnd: numeric("rpm_vnd", { precision: 14, scale: 2 }).notNull().default("0"),
    avgViewDurationSec: integer("avg_view_duration_sec").notNull().default(0),
    source: text("source").notNull().default("data_api_snapshot"), // 'analytics_api' | 'data_api_snapshot'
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

export const channelTasks = pgTable("channel_tasks", {
  id: uuid("id").defaultRandom().primaryKey(),
  channelId: uuid("channel_id")
    .notNull()
    .references(() => channels.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
  dueDate: date("due_date"),
  status: text("status").notNull().default("todo"), // 'todo' | 'in_progress' | 'done'
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const channelResources = pgTable("channel_resources", {
  id: uuid("id").defaultRandom().primaryKey(),
  channelId: uuid("channel_id")
    .notNull()
    .references(() => channels.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  category: text("category").notNull().default("drive"), // 'drive' | 'canva' | 'sheet' | 'doc' | 'folder' | 'other'
  url: text("url").notNull(),
  note: text("note"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const channelComments = pgTable("channel_comments", {
  id: uuid("id").defaultRandom().primaryKey(),
  channelId: uuid("channel_id")
    .notNull()
    .references(() => channels.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export interface LiveChecklistItem {
  id: string;
  label: string;
  checked: boolean;
}

export const channelLiveSetups = pgTable("channel_live_setups", {
  channelId: uuid("channel_id")
    .primaryKey()
    .references(() => channels.id, { onDelete: "cascade" }),
  streamUrl: text("stream_url"),
  encryptedStreamKey: text("encrypted_stream_key"),
  resolutionPreset: text("resolution_preset").default("1080p60"),
  checklist: jsonb("checklist").$type<LiveChecklistItem[]>().notNull().default([]),
  notes: text("notes"),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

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
  (table) => [index("sync_logs_started_idx").on(table.startedAt)]
);
