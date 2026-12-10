import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import {
  channelAuditLogs,
  channelGoogleConnections,
  channels,
  markets,
  users,
} from "@/db/schema";
import { canEditChannel, canViewChannel, getCurrentUser } from "@/lib/auth";
import { normalizeVietnamese } from "@/lib/utils";
import { DEMO_CHANNELS, DEMO_MARKETS, DEMO_USERS_LIST } from "@/services/demo-data";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;

  if (!isDatabaseConfigured()) {
    const ch = DEMO_CHANNELS.find((c) => c.id === id);
    if (!ch) return NextResponse.json({ error: "Không tìm thấy kênh" }, { status: 404 });
    if (!canViewChannel(user, { managerId: ch.managerId, status: ch.status })) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json({
      channel: ch,
      markets: DEMO_MARKETS,
      users: DEMO_USERS_LIST,
      canEdit: canEditChannel(user, { managerId: ch.managerId }),
    });
  }

  const db = getDb();
  // Lookups (markets/users) are public reference data; fetch them together
  // with the channel so the panel loads in a single round trip.
  const [[row], marketList, userList] = await Promise.all([
    db
      .select({
        channel: channels,
        marketName: markets.name,
        marketColor: markets.color,
        managerName: users.fullName,
        googleStatus: channelGoogleConnections.status,
        googleEmail: channelGoogleConnections.googleEmail,
        googleConnectedAt: channelGoogleConnections.connectedAt,
        refreshTokenExpiresAt: channelGoogleConnections.refreshTokenExpiresAt,
        googleLastError: channelGoogleConnections.lastError,
      })
      .from(channels)
      .leftJoin(markets, eq(channels.marketId, markets.id))
      .leftJoin(users, eq(channels.managerId, users.id))
      .leftJoin(channelGoogleConnections, eq(channels.id, channelGoogleConnections.channelId))
      .where(eq(channels.id, id))
      .limit(1),
    db.select().from(markets).orderBy(markets.name),
    db
      .select({ id: users.id, fullName: users.fullName, email: users.email, role: users.role })
      .from(users)
      .orderBy(users.fullName),
  ]);

  if (!row) {
    return NextResponse.json({ error: "Không tìm thấy kênh" }, { status: 404 });
  }

  if (
    !canViewChannel(user, {
      managerId: row.channel.managerId,
      status: row.channel.status,
    })
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({
    channel: {
      ...row.channel,
      marketName: row.marketName ?? null,
      marketColor: row.marketColor ?? null,
      managerName: row.managerName ?? null,
      googleConnectionStatus: row.googleStatus ?? "disconnected",
      googleEmail: row.googleEmail ?? null,
      googleConnectedAt: row.googleConnectedAt?.toISOString() ?? null,
      refreshTokenExpiresAt: row.refreshTokenExpiresAt?.toISOString() ?? null,
      googleLastError: row.googleLastError ?? null,
    },
    markets: marketList,
    users: userList,
    canEdit: canEditChannel(user, { managerId: row.channel.managerId }),
  });
}

const UpdateChannelSchema = z.object({
  status: z.string().optional(),
  monetizationStatus: z.string().optional(),
  creationStatus: z.string().optional(),
  ownershipType: z.string().optional(),
  marketId: z.string().uuid().nullable().optional(),
  cmsNetwork: z.string().nullable().optional(),
  managerId: z.string().uuid().nullable().optional(),
  managerRole: z.string().nullable().optional(),
  managerAssignedAt: z.string().nullable().optional(),
  partnerName: z.string().nullable().optional(),
  managedSince: z.string().nullable().optional(),
  driveUrl: z.string().nullable().optional(),
  canvaUrl: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  isRunningAds: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const body = await req.json();
  const parsed = UpdateChannelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: true, demo: true });
  }

  const db = getDb();
  const [existing] = await db.select().from(channels).where(eq(channels.id, id)).limit(1);
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy kênh" }, { status: 404 });
  }

  if (!canEditChannel(user, { managerId: existing.managerId })) {
    return NextResponse.json({ error: "Không có quyền chỉnh sửa kênh này" }, { status: 403 });
  }

  const updates = parsed.data;
  const changes: Record<string, { from: unknown; to: unknown }> = {};

  for (const [key, val] of Object.entries(updates)) {
    const prev = (existing as Record<string, unknown>)[key];
    if (val !== undefined && prev !== val) {
      changes[key] = { from: prev, to: val };
    }
  }

  const nextMarketId =
    updates.marketId !== undefined ? updates.marketId : existing.marketId;
  const nextManagerId =
    updates.managerId !== undefined ? updates.managerId : existing.managerId;

  let marketName = "";
  if (nextMarketId) {
    const [m] = await db
      .select({ name: markets.name })
      .from(markets)
      .where(eq(markets.id, nextMarketId))
      .limit(1);
    marketName = m?.name ?? "";
  }

  let managerName = "";
  if (nextManagerId) {
    const [u] = await db
      .select({ fullName: users.fullName })
      .from(users)
      .where(eq(users.id, nextManagerId))
      .limit(1);
    managerName = u?.fullName ?? "";
  }

  const searchText = normalizeVietnamese(
    `${existing.title} ${existing.youtubeChannelId} ${existing.customUrl ?? ""} ${marketName} ${managerName}`
  );

  const [updated] = await db
    .update(channels)
    .set({
      ...updates,
      searchText,
      updatedAt: new Date(),
    })
    .where(eq(channels.id, id))
    .returning();

  if (Object.keys(changes).length > 0) {
    await db.insert(channelAuditLogs).values({
      channelId: id,
      actorId: user.id,
      action: "Cập nhật thông tin kênh",
      changes,
    });
  }

  return NextResponse.json({ channel: updated });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") {
    return NextResponse.json({ error: "Chỉ Admin mới được xóa kênh" }, { status: 403 });
  }

  const { id } = await context.params;
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: true, demo: true });
  }

  const db = getDb();
  await db.delete(channels).where(eq(channels.id, id));
  return NextResponse.json({ ok: true });
}
