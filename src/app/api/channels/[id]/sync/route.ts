import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";
import { channels } from "@/db/schema";
import { canEditChannel, getCurrentUser } from "@/lib/auth";
import { syncSingleChannel } from "@/services/channel-sync";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      ok: true,
      demo: true,
      message: "Demo Mode: Đã mô phỏng cập nhật số liệu kênh.",
    });
  }

  const db = getDb();
  const [channel] = await db.select().from(channels).where(eq(channels.id, id)).limit(1);
  if (!channel) return NextResponse.json({ error: "Không tìm thấy kênh" }, { status: 404 });
  if (!canEditChannel(user, { managerId: channel.managerId })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const result = await syncSingleChannel(id, {
    syncType: "manual",
    backfillDays: 35,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.message }, { status: 500 });
  }
  return NextResponse.json(result);
}
