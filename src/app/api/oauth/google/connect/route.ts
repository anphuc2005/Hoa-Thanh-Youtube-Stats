import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";
import { channels } from "@/db/schema";
import { canEditChannel, getCurrentUser } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto";
import { buildGoogleAuthUrl } from "@/services/youtube-analytics";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const channelId = searchParams.get("channelId");
  if (!channelId) {
    return NextResponse.json({ error: "Thiếu channelId" }, { status: 400 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Cần cấu hình DATABASE_URL và GOOGLE_CLIENT_ID để kết nối Google OAuth." },
      { status: 400 }
    );
  }

  const db = getDb();
  const [channel] = await db
    .select()
    .from(channels)
    .where(eq(channels.id, channelId))
    .limit(1);

  if (!channel) {
    return NextResponse.json({ error: "Không tìm thấy kênh" }, { status: 404 });
  }

  if (!canEditChannel(user, { managerId: channel.managerId })) {
    return NextResponse.json({ error: "Không có quyền kết nối Google cho kênh này" }, { status: 403 });
  }

  const statePayload = JSON.stringify({
    channelId,
    userId: user.id,
    ts: Date.now(),
  });
  const encryptedState = encryptSecret(statePayload);
  const url = buildGoogleAuthUrl(encryptedState);

  return NextResponse.redirect(url);
}
