import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";
import { channelAuditLogs, channels } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { normalizeVietnamese } from "@/lib/utils";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role === "viewer") {
    return NextResponse.json({ error: "Không có quyền nhận kênh" }, { status: 403 });
  }

  const { id } = await context.params;
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: true, demo: true });
  }

  const db = getDb();
  const [existing] = await db.select().from(channels).where(eq(channels.id, id)).limit(1);
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy kênh" }, { status: 404 });
  }

  if (existing.managerId && user.role !== "admin") {
    return NextResponse.json({ error: "Kênh này đã có người phụ trách" }, { status: 409 });
  }

  const today = new Date().toISOString().slice(0, 10);
  const nextStatus = existing.status === "Chưa Làm" ? "Đang Làm" : existing.status;

  await db
    .update(channels)
    .set({
      managerId: user.id,
      managerAssignedAt: today,
      managedSince: existing.managedSince ?? today,
      status: nextStatus,
      searchText: normalizeVietnamese(
        `${existing.title} ${existing.youtubeChannelId} ${user.fullName}`
      ),
      updatedAt: new Date(),
    })
    .where(eq(channels.id, id));

  await db.insert(channelAuditLogs).values({
    channelId: id,
    actorId: user.id,
    action: "Nhận kênh từ Kho kênh chờ làm",
    changes: {
      managerId: { from: existing.managerId, to: user.id },
      status: { from: existing.status, to: nextStatus },
    },
  });

  return NextResponse.json({ ok: true });
}
