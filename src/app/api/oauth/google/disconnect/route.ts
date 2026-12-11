import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import {
  channelAuditLogs,
  channelGoogleConnections,
  channels,
} from "@/db/schema";
import { canManageGoogleOAuth, getCurrentUser } from "@/lib/auth";

const DisconnectSchema = z.object({
  channelId: z.string().uuid(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const parsed = DisconnectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "channelId không hợp lệ" }, { status: 400 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: true, demo: true });
  }

  const db = getDb();
  const [channel] = await db
    .select()
    .from(channels)
    .where(eq(channels.id, parsed.data.channelId))
    .limit(1);

  if (!channel) {
    return NextResponse.json({ error: "Không tìm thấy kênh" }, { status: 404 });
  }

  if (!canManageGoogleOAuth(user)) {
    return NextResponse.json({ error: "Chỉ Admin mới có quyền ngắt kết nối Google" }, { status: 403 });
  }

  await db
    .delete(channelGoogleConnections)
    .where(eq(channelGoogleConnections.channelId, channel.id));

  await db.insert(channelAuditLogs).values({
    channelId: channel.id,
    actorId: user.id,
    action: "Ngắt kết nối Google OAuth",
    changes: { googleConnection: { from: "connected", to: "disconnected" } },
  });

  return NextResponse.json({ ok: true });
}
