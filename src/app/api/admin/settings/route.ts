import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { appSettings, channels, syncLogs, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { DEMO_USERS_LIST } from "@/services/demo-data";
import { getUsdToVndRate, invalidateUsdToVndCache } from "@/services/exchange-rate";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") {
    return NextResponse.json({ error: "Chỉ Admin mới được truy cập" }, { status: 403 });
  }

  const fx = await getUsdToVndRate();

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      users: DEMO_USERS_LIST,
      exchangeRate: fx,
      override: { enabled: false, rate: fx.rate },
      syncLogs: [
        {
          id: "sl-1",
          channelTitle: "Hoa Thanh Lofi Beats",
          syncType: "cron_analytics",
          status: "success",
          message: "Đã đồng bộ Analytics (7 ngày) & Video",
          startedAt: new Date(Date.now() - 1800_000).toISOString(),
        },
      ],
    });
  }

  const db = getDb();
  const [userRows, overrideRow, logs] = await Promise.all([
    db.select().from(users).orderBy(users.fullName),
    db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, "usd_to_vnd_override"))
      .limit(1),
    db
      .select({
        id: syncLogs.id,
        channelTitle: channels.title,
        syncType: syncLogs.syncType,
        status: syncLogs.status,
        message: syncLogs.message,
        startedAt: syncLogs.startedAt,
        finishedAt: syncLogs.finishedAt,
      })
      .from(syncLogs)
      .leftJoin(channels, eq(syncLogs.channelId, channels.id))
      .orderBy(desc(syncLogs.startedAt))
      .limit(50),
  ]);

  const overrideVal = overrideRow[0]?.value as
    | { enabled?: boolean; rate?: number }
    | undefined;

  return NextResponse.json({
    users: userRows,
    exchangeRate: fx,
    override: {
      enabled: overrideVal?.enabled ?? false,
      rate: overrideVal?.rate ?? fx.rate,
    },
    syncLogs: logs,
  });
}

const PatchAdminSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("user_role"),
    userId: z.string().uuid(),
    role: z.enum(["admin", "manager", "viewer"]),
    canViewRevenue: z.boolean(),
  }),
  z.object({
    type: z.literal("fx_override"),
    enabled: z.boolean(),
    rate: z.number().positive(),
  }),
]);

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = PatchAdminSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  if (!isDatabaseConfigured()) return NextResponse.json({ ok: true, demo: true });

  const db = getDb();
  if (parsed.data.type === "user_role") {
    await db
      .update(users)
      .set({
        role: parsed.data.role,
        canViewRevenue: parsed.data.canViewRevenue,
        updatedAt: new Date(),
      })
      .where(eq(users.id, parsed.data.userId));
  } else {
    await db
      .insert(appSettings)
      .values({
        key: "usd_to_vnd_override",
        value: { enabled: parsed.data.enabled, rate: parsed.data.rate },
        updatedBy: user.id,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: {
          value: { enabled: parsed.data.enabled, rate: parsed.data.rate },
          updatedBy: user.id,
          updatedAt: new Date(),
        },
      });
    invalidateUsdToVndCache();
  }

  return NextResponse.json({ ok: true });
}
