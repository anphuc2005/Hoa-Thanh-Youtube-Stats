import { and, asc, count, desc, eq, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import {
  channelGoogleConnections,
  channels,
  markets,
  users,
} from "@/db/schema";
import { canViewAllChannels, type AppUser } from "@/lib/auth";
import {
  CHANNEL_STATUSES,
  CREATION_STATUSES,
  MONETIZATION_STATUSES,
  OWNERSHIP_TYPES,
} from "@/lib/constants";
import { normalizeVietnamese } from "@/lib/utils";
import { DEMO_CHANNELS, DEMO_MARKETS, DEMO_USERS_LIST } from "@/services/demo-data";

export interface ChannelFilterInput {
  search?: string;
  statuses?: string[];
  monetizations?: string[];
  creations?: string[];
  ownerships?: string[];
  marketId?: string;
  pendingOnly?: boolean;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  page?: number;
  limit?: number;
}

export interface ChannelListItem {
  id: string;
  youtubeChannelId: string;
  title: string;
  avatarUrl: string | null;
  customUrl: string | null;
  subscriberCount: number;
  videoCount: number;
  totalViews: number;
  status: string;
  monetizationStatus: string;
  creationStatus: string;
  ownershipType: string;
  marketId: string | null;
  marketName: string | null;
  marketColor: string | null;
  cmsNetwork: string | null;
  managerId: string | null;
  managerName: string | null;
  managerOnline: boolean;
  isRunningAds: boolean;
  views28d: number;
  latestDayViews: number;
  latestDayDate: string | null;
  sparkline28d: number[];
  googleConnectionStatus: string;
  googleEmail: string | null;
  refreshTokenExpiresAt: string | null;
  lastSyncedAt: string | null;
}

export interface FacetCounts {
  totalAll: number;
  status: Record<string, number>;
  monetization: Record<string, number>;
  creation: Record<string, number>;
  ownership: Record<string, number>;
}

export interface ChannelQueryResult {
  items: ChannelListItem[];
  totalFiltered: number;
  facets: FacetCounts;
  markets: { id: string; name: string; color: string }[];
  managers: { id: string; fullName: string; online: boolean }[];
}

function buildEmptyFacets(): FacetCounts {
  const status: Record<string, number> = {};
  const monetization: Record<string, number> = {};
  const creation: Record<string, number> = {};
  const ownership: Record<string, number> = {};
  for (const s of CHANNEL_STATUSES) status[s] = 0;
  for (const m of MONETIZATION_STATUSES) monetization[m] = 0;
  for (const c of CREATION_STATUSES) creation[c] = 0;
  for (const o of OWNERSHIP_TYPES) ownership[o] = 0;
  return { totalAll: 0, status, monetization, creation, ownership };
}

function isUserOnline(lastSeen: Date | null | undefined): boolean {
  if (!lastSeen) return false;
  return Date.now() - lastSeen.getTime() < 5 * 60 * 1000;
}

/* -------------------------------------------------------------------------- */
/*                         SQL condition builders (DB)                         */
/* -------------------------------------------------------------------------- */

function buildRbacWhere(user: AppUser): SQL | undefined {
  if (canViewAllChannels(user)) return undefined;
  if (user.role === "manager") {
    return or(
      eq(channels.managerId, user.id),
      eq(channels.status, "Chưa Làm"),
      isNull(channels.managerId)
    );
  }
  return eq(channels.managerId, user.id);
}

/**
 * Full WHERE clause (RBAC + list filters). Exported so other endpoints
 * (e.g. overview chart) can reuse it as a subquery instead of shipping
 * thousands of IDs back and forth.
 */
export function buildChannelWhere(
  user: AppUser,
  filters: ChannelFilterInput
): SQL | undefined {
  const conditions: (SQL | undefined)[] = [buildRbacWhere(user)];

  if (filters.pendingOnly) {
    conditions.push(or(eq(channels.status, "Chưa Làm"), isNull(channels.managerId)));
  }
  if (filters.statuses?.length) {
    conditions.push(inArray(channels.status, filters.statuses));
  }
  if (filters.monetizations?.length) {
    conditions.push(inArray(channels.monetizationStatus, filters.monetizations));
  }
  if (filters.creations?.length) {
    conditions.push(inArray(channels.creationStatus, filters.creations));
  }
  if (filters.ownerships?.length) {
    conditions.push(inArray(channels.ownershipType, filters.ownerships));
  }
  if (filters.marketId) {
    conditions.push(eq(channels.marketId, filters.marketId));
  }
  if (filters.search?.trim()) {
    const norm = `%${normalizeVietnamese(filters.search)}%`;
    conditions.push(
      or(
        sql`${channels.searchText} ILIKE ${norm}`,
        sql`${channels.youtubeChannelId} ILIKE ${norm}`
      )
    );
  }

  const defined = conditions.filter((c): c is SQL => Boolean(c));
  return defined.length > 0 ? and(...defined) : undefined;
}

function buildOrderBy(sortBy: string, sortDir: "asc" | "desc"): SQL[] {
  const dir = sortDir === "asc" ? asc : desc;
  let primary: SQL;
  switch (sortBy) {
    case "title":
      primary = dir(channels.title);
      break;
    case "views28d":
      primary = dir(channels.views28d);
      break;
    case "subscribers":
      primary = dir(channels.subscriberCount);
      break;
    case "status":
      primary = dir(channels.status);
      break;
    case "monetization":
      primary = dir(channels.monetizationStatus);
      break;
    case "market":
      primary =
        sortDir === "asc"
          ? sql`${markets.name} ASC NULLS LAST`
          : sql`${markets.name} DESC NULLS LAST`;
      break;
    case "24h":
    default:
      primary = dir(channels.latestDayViews);
      break;
  }
  // Stable tiebreaker so pagination never shows duplicates / gaps
  return [primary, asc(channels.id)];
}

/* -------------------------------------------------------------------------- */
/*                               Demo-mode helpers                             */
/* -------------------------------------------------------------------------- */

function sortItems(
  items: ChannelListItem[],
  sortBy: string,
  sortDir: "asc" | "desc"
): ChannelListItem[] {
  const dir = sortDir === "asc" ? 1 : -1;
  return [...items].sort((a, b) => {
    switch (sortBy) {
      case "title":
        return a.title.localeCompare(b.title, "vi") * dir;
      case "views28d":
        return (a.views28d - b.views28d) * dir;
      case "subscribers":
        return (a.subscriberCount - b.subscriberCount) * dir;
      case "status":
        return a.status.localeCompare(b.status, "vi") * dir;
      case "monetization":
        return a.monetizationStatus.localeCompare(b.monetizationStatus, "vi") * dir;
      case "market":
        return (a.marketName ?? "").localeCompare(b.marketName ?? "", "vi") * dir;
      case "24h":
      default:
        return (a.latestDayViews - b.latestDayViews) * dir;
    }
  });
}

function queryDemoChannels(
  user: AppUser,
  filters: ChannelFilterInput,
  page: number,
  limit: number,
  sortBy: string,
  sortDir: "asc" | "desc"
): ChannelQueryResult {
  const scoped = DEMO_CHANNELS.filter((c) => {
    if (canViewAllChannels(user)) return true;
    if (c.managerId === user.id) return true;
    if (user.role === "manager" && (c.status === "Chưa Làm" || !c.managerId)) {
      return true;
    }
    return false;
  }).map<ChannelListItem>((c) => ({
    id: c.id,
    youtubeChannelId: c.youtubeChannelId,
    title: c.title,
    avatarUrl: c.avatarUrl,
    customUrl: c.customUrl,
    subscriberCount: c.subscriberCount,
    videoCount: c.videoCount,
    totalViews: c.totalViews,
    status: c.status,
    monetizationStatus: c.monetizationStatus,
    creationStatus: c.creationStatus,
    ownershipType: c.ownershipType,
    marketId: c.marketId,
    marketName: c.marketName,
    marketColor: c.marketColor,
    cmsNetwork: c.cmsNetwork,
    managerId: c.managerId,
    managerName: c.managerName,
    managerOnline: c.managerOnline,
    isRunningAds: c.isRunningAds,
    views28d: c.views28d,
    latestDayViews: c.latestDayViews,
    latestDayDate: c.latestDayDate,
    sparkline28d: c.sparkline28d,
    googleConnectionStatus: c.googleConnectionStatus,
    googleEmail: c.googleEmail,
    refreshTokenExpiresAt: c.refreshTokenExpiresAt,
    lastSyncedAt: null,
  }));

  const facets = buildEmptyFacets();
  facets.totalAll = scoped.length;
  for (const c of scoped) {
    facets.status[c.status] = (facets.status[c.status] ?? 0) + 1;
    facets.monetization[c.monetizationStatus] =
      (facets.monetization[c.monetizationStatus] ?? 0) + 1;
    facets.creation[c.creationStatus] = (facets.creation[c.creationStatus] ?? 0) + 1;
    facets.ownership[c.ownershipType] = (facets.ownership[c.ownershipType] ?? 0) + 1;
  }

  const normSearch = filters.search ? normalizeVietnamese(filters.search) : "";
  const filtered = scoped.filter((c) => {
    if (filters.pendingOnly && c.status !== "Chưa Làm" && c.managerId !== null) {
      return false;
    }
    if (normSearch) {
      const hay = normalizeVietnamese(
        `${c.title} ${c.youtubeChannelId} ${c.marketName ?? ""} ${c.managerName ?? ""}`
      );
      if (!hay.includes(normSearch)) return false;
    }
    if (filters.statuses?.length && !filters.statuses.includes(c.status)) return false;
    if (
      filters.monetizations?.length &&
      !filters.monetizations.includes(c.monetizationStatus)
    ) {
      return false;
    }
    if (filters.creations?.length && !filters.creations.includes(c.creationStatus)) {
      return false;
    }
    if (filters.ownerships?.length && !filters.ownerships.includes(c.ownershipType)) {
      return false;
    }
    if (filters.marketId && c.marketId !== filters.marketId) return false;
    return true;
  });

  const sorted = sortItems(filtered, sortBy, sortDir);

  return {
    items: sorted.slice((page - 1) * limit, page * limit),
    totalFiltered: sorted.length,
    facets,
    markets: DEMO_MARKETS.map((m) => ({ id: m.id, name: m.name, color: m.color })),
    managers: DEMO_USERS_LIST.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      online: u.online,
    })),
  };
}

/* -------------------------------------------------------------------------- */
/*                                  Main query                                 */
/* -------------------------------------------------------------------------- */

export async function queryChannelsWithFacets(
  user: AppUser,
  filters: ChannelFilterInput,
  options: { maxLimit?: number; includeLookups?: boolean } = {}
): Promise<ChannelQueryResult> {
  const maxLimit = options.maxLimit ?? 500;
  const includeLookups = options.includeLookups ?? true;
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(maxLimit, Math.max(1, filters.limit ?? 100));
  const sortBy = filters.sortBy ?? "24h";
  const sortDir = filters.sortDir ?? "desc";

  if (!isDatabaseConfigured()) {
    return queryDemoChannels(user, filters, page, limit, sortBy, sortDir);
  }

  const db = getDb();
  const rbacWhere = buildRbacWhere(user);
  const where = buildChannelWhere(user, filters);

  // All of these are independent -> run them concurrently so the request
  // costs ~1 database round trip instead of 4-5 sequential ones.
  const [facetRows, [{ total }], rows, marketRows, managerRows] = await Promise.all([
    // Facet counts aggregated in SQL (a few dozen rows max, not thousands)
    db
      .select({
        status: channels.status,
        monetizationStatus: channels.monetizationStatus,
        creationStatus: channels.creationStatus,
        ownershipType: channels.ownershipType,
        n: count(),
      })
      .from(channels)
      .where(rbacWhere)
      .groupBy(
        channels.status,
        channels.monetizationStatus,
        channels.creationStatus,
        channels.ownershipType
      ),

    db.select({ total: count() }).from(channels).where(where),

    // Only the current page is fetched; sorting happens in Postgres
    db
      .select({
        id: channels.id,
        youtubeChannelId: channels.youtubeChannelId,
        title: channels.title,
        avatarUrl: channels.avatarUrl,
        customUrl: channels.customUrl,
        subscriberCount: channels.subscriberCount,
        videoCount: channels.videoCount,
        totalViews: channels.totalViews,
        status: channels.status,
        monetizationStatus: channels.monetizationStatus,
        creationStatus: channels.creationStatus,
        ownershipType: channels.ownershipType,
        marketId: channels.marketId,
        marketName: markets.name,
        marketColor: markets.color,
        cmsNetwork: channels.cmsNetwork,
        managerId: channels.managerId,
        managerName: users.fullName,
        managerLastSeen: users.lastSeenAt,
        isRunningAds: channels.isRunningAds,
        views28d: channels.views28d,
        latestDayViews: channels.latestDayViews,
        latestDayDate: channels.latestDayDate,
        sparkline28d: channels.sparkline28d,
        lastSyncedAt: channels.lastSyncedAt,
        googleStatus: channelGoogleConnections.status,
        googleEmail: channelGoogleConnections.googleEmail,
        refreshTokenExpiresAt: channelGoogleConnections.refreshTokenExpiresAt,
      })
      .from(channels)
      .leftJoin(markets, eq(channels.marketId, markets.id))
      .leftJoin(users, eq(channels.managerId, users.id))
      .leftJoin(channelGoogleConnections, eq(channels.id, channelGoogleConnections.channelId))
      .where(where)
      .orderBy(...buildOrderBy(sortBy, sortDir))
      .limit(limit)
      .offset((page - 1) * limit),

    includeLookups
      ? db
          .select({ id: markets.id, name: markets.name, color: markets.color })
          .from(markets)
          .orderBy(markets.name)
      : Promise.resolve([] as { id: string; name: string; color: string }[]),

    includeLookups
      ? db
          .select({ id: users.id, fullName: users.fullName, lastSeenAt: users.lastSeenAt })
          .from(users)
          .orderBy(users.fullName)
      : Promise.resolve([] as { id: string; fullName: string; lastSeenAt: Date | null }[]),
  ]);

  const facets = buildEmptyFacets();
  for (const r of facetRows) {
    const n = Number(r.n);
    facets.totalAll += n;
    facets.status[r.status] = (facets.status[r.status] ?? 0) + n;
    facets.monetization[r.monetizationStatus] =
      (facets.monetization[r.monetizationStatus] ?? 0) + n;
    facets.creation[r.creationStatus] = (facets.creation[r.creationStatus] ?? 0) + n;
    facets.ownership[r.ownershipType] = (facets.ownership[r.ownershipType] ?? 0) + n;
  }

  const items: ChannelListItem[] = rows.map((r) => ({
    id: r.id,
    youtubeChannelId: r.youtubeChannelId,
    title: r.title,
    avatarUrl: r.avatarUrl,
    customUrl: r.customUrl,
    subscriberCount: Number(r.subscriberCount ?? 0),
    videoCount: Number(r.videoCount ?? 0),
    totalViews: Number(r.totalViews ?? 0),
    status: r.status,
    monetizationStatus: r.monetizationStatus,
    creationStatus: r.creationStatus,
    ownershipType: r.ownershipType,
    marketId: r.marketId,
    marketName: r.marketName ?? null,
    marketColor: r.marketColor ?? null,
    cmsNetwork: r.cmsNetwork,
    managerId: r.managerId,
    managerName: r.managerName ?? null,
    managerOnline: isUserOnline(r.managerLastSeen),
    isRunningAds: r.isRunningAds,
    views28d: Number(r.views28d ?? 0),
    latestDayViews: Number(r.latestDayViews ?? 0),
    latestDayDate: r.latestDayDate ?? null,
    sparkline28d: Array.isArray(r.sparkline28d) ? r.sparkline28d : [],
    googleConnectionStatus: r.googleStatus ?? "disconnected",
    googleEmail: r.googleEmail ?? null,
    refreshTokenExpiresAt: r.refreshTokenExpiresAt?.toISOString() ?? null,
    lastSyncedAt: r.lastSyncedAt?.toISOString() ?? null,
  }));

  return {
    items,
    totalFiltered: Number(total ?? 0),
    facets,
    markets: marketRows,
    managers: managerRows.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      online: isUserOnline(u.lastSeenAt),
    })),
  };
}
