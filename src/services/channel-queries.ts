import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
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
      case "24h":
        return (a.latestDayViews - b.latestDayViews) * dir;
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
      default:
        return (a.latestDayViews - b.latestDayViews) * dir;
    }
  });
}

export async function queryChannelsWithFacets(
  user: AppUser,
  filters: ChannelFilterInput
): Promise<{
  items: ChannelListItem[];
  allFilteredIds: string[];
  totalFiltered: number;
  facets: FacetCounts;
  markets: { id: string; name: string; color: string }[];
  managers: { id: string; fullName: string; online: boolean }[];
}> {
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(500, Math.max(10, filters.limit ?? 100));
  const sortBy = filters.sortBy ?? "24h";
  const sortDir = filters.sortDir ?? "desc";

  if (!isDatabaseConfigured()) {
    // Demo mode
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
      lastSyncedAt: new Date().toISOString(),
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
    const paged = sorted.slice((page - 1) * limit, page * limit);

    return {
      items: paged,
      allFilteredIds: sorted.map((c) => c.id),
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

  const db = getDb();

  // RBAC base scope
  const rbacWhere = canViewAllChannels(user)
    ? undefined
    : user.role === "manager"
    ? or(
        eq(channels.managerId, user.id),
        eq(channels.status, "Chưa Làm"),
        isNull(channels.managerId)
      )
    : eq(channels.managerId, user.id);

  // Fetch facet counts on RBAC-scoped rows
  const baseRowsForFacets = await db
    .select({
      status: channels.status,
      monetizationStatus: channels.monetizationStatus,
      creationStatus: channels.creationStatus,
      ownershipType: channels.ownershipType,
    })
    .from(channels)
    .where(rbacWhere);

  const facets = buildEmptyFacets();
  facets.totalAll = baseRowsForFacets.length;
  for (const r of baseRowsForFacets) {
    facets.status[r.status] = (facets.status[r.status] ?? 0) + 1;
    facets.monetization[r.monetizationStatus] =
      (facets.monetization[r.monetizationStatus] ?? 0) + 1;
    facets.creation[r.creationStatus] = (facets.creation[r.creationStatus] ?? 0) + 1;
    facets.ownership[r.ownershipType] = (facets.ownership[r.ownershipType] ?? 0) + 1;
  }

  // Build filtered query conditions
  const conditions = [];
  if (rbacWhere) conditions.push(rbacWhere);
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

  const rows = await db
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
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(channels.latestDayViews));

  const mapped: ChannelListItem[] = rows.map((r) => ({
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

  const sorted = sortItems(mapped, sortBy, sortDir);
  const paged = sorted.slice((page - 1) * limit, page * limit);

  const [marketRows, managerRows] = await Promise.all([
    db
      .select({ id: markets.id, name: markets.name, color: markets.color })
      .from(markets)
      .orderBy(markets.name),
    db
      .select({ id: users.id, fullName: users.fullName, lastSeenAt: users.lastSeenAt })
      .from(users)
      .orderBy(users.fullName),
  ]);

  return {
    items: paged,
    allFilteredIds: sorted.map((c) => c.id),
    totalFiltered: sorted.length,
    facets,
    markets: marketRows,
    managers: managerRows.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      online: isUserOnline(u.lastSeenAt),
    })),
  };
}
