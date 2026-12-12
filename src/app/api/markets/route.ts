import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { channels, markets } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { normalizeVietnamese } from "@/lib/utils";
import { DEMO_CHANNELS, DEMO_MARKETS } from "@/services/demo-data";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!isDatabaseConfigured()) {
    const items = DEMO_MARKETS.map((m) => {
      const chs = DEMO_CHANNELS.filter((c) => c.marketId === m.id);
      return {
        ...m,
        channelCount: chs.length,
        activeCount: chs.filter((c) => c.status === "Đang Làm").length,
        views28d: chs.reduce((a, b) => a + b.views28d, 0),
        subscribersTotal: chs.reduce((a, b) => a + b.subscriberCount, 0),
      };
    });
    return NextResponse.json({ markets: items });
  }

  const db = getDb();
  const rows = await db
    .select({
      id: markets.id,
      name: markets.name,
      slug: markets.slug,
      description: markets.description,
      color: markets.color,
      createdAt: markets.createdAt,
      channelCount: sql<number>`COUNT(${channels.id})::int`,
      activeCount: sql<number>`COUNT(CASE WHEN ${channels.status} = 'Đang Làm' THEN 1 END)::int`,
      views28d: sql<number | null>`SUM(CASE WHEN ${channels.views28dDays} > 0 THEN ${channels.views28d} END)::bigint`,
      estimated: sql<boolean>`COALESCE(bool_or(${channels.viewsEstimated}), false)`,
      subscribersTotal: sql<number | null>`SUM(CASE WHEN NOT ${channels.subscriberCountHidden} THEN ${channels.subscriberCount} END)::bigint`,
    })
    .from(markets)
    .leftJoin(channels, eq(channels.marketId, markets.id))
    .groupBy(markets.id)
    .orderBy(markets.name);

  return NextResponse.json({
    markets: rows.map((r) => ({
      ...r,
      views28d: r.views28d === null ? null : Number(r.views28d),
      subscribersTotal: r.subscribersTotal === null ? null : Number(r.subscribersTotal),
    })),
  });
}

const CreateMarketSchema = z.object({
  name: z.string().min(1, "Tên thị trường không được để trống"),
  description: z.string().nullable().optional(),
  color: z.string().default("#3b82f6"),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role === "viewer") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = CreateMarketSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" },
      { status: 400 }
    );
  }

  if (!isDatabaseConfigured()) return NextResponse.json({ ok: true, demo: true });

  const db = getDb();
  const slug = normalizeVietnamese(parsed.data.name).replace(/[^a-z0-9]+/g, "-");
  const [created] = await db
    .insert(markets)
    .values({
      name: parsed.data.name.trim(),
      slug,
      description: parsed.data.description ?? null,
      color: parsed.data.color,
    })
    .returning();

  return NextResponse.json({ market: created });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") {
    return NextResponse.json({ error: "Chỉ Admin mới được xóa thị trường" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Thiếu id" }, { status: 400 });

  if (!isDatabaseConfigured()) return NextResponse.json({ ok: true, demo: true });

  const db = getDb();
  await db.delete(markets).where(eq(markets.id, id));
  return NextResponse.json({ ok: true });
}
