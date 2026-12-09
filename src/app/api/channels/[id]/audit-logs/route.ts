import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";
import { channelAuditLogs, channels, users } from "@/db/schema";
import { canViewChannel, getCurrentUser } from "@/lib/auth";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      logs: [
        {
          id: "log-1",
          action: "Cập nhật thông tin kênh",
          actorName: "Nguyễn Văn An",
          changes: { status: { from: "Chưa Làm", to: "Đang Làm" } },
          createdAt: new Date(Date.now() - 86400_000).toISOString(),
        },
        {
          id: "log-2",
          action: "Kết nối Google Analytics OAuth",
          actorName: "Trần Thị Bình",
          changes: null,
          createdAt: new Date(Date.now() - 3 * 86400_000).toISOString(),
        },
      ],
    });
  }

  const db = getDb();
  const [channel] = await db.select().from(channels).where(eq(channels.id, id)).limit(1);
  if (!channel) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!canViewChannel(user, { managerId: channel.managerId, status: channel.status })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rows = await db
    .select({
      id: channelAuditLogs.id,
      action: channelAuditLogs.action,
      changes: channelAuditLogs.changes,
      createdAt: channelAuditLogs.createdAt,
      actorName: users.fullName,
    })
    .from(channelAuditLogs)
    .leftJoin(users, eq(channelAuditLogs.actorId, users.id))
    .where(eq(channelAuditLogs.channelId, id))
    .orderBy(desc(channelAuditLogs.createdAt))
    .limit(100);

  return NextResponse.json({ logs: rows });
}
