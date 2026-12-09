import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";
import { channels, channelVideos } from "@/db/schema";
import { canViewChannel, getCurrentUser } from "@/lib/auth";
import { DEMO_CHANNELS } from "@/services/demo-data";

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
    const videos = Array.from({ length: 12 }).map((_, i) => ({
      id: `v-${id}-${i}`,
      youtubeVideoId: "dQw4w9WgXcQ",
      title: `${ch.title} — Tập #${12 - i} (Video mẫu Demo)`,
      thumbnailUrl: "https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg",
      publishedAt: new Date(Date.now() - i * 3 * 86400_000).toISOString(),
      viewCount: Math.round(15000 + Math.sin(i + 1) * 9000),
      likeCount: Math.round(620 + i * 25),
      commentCount: Math.round(48 + i * 3),
      durationSec: 642,
    }));
    return NextResponse.json({ videos });
  }

  const db = getDb();
  const [channel] = await db.select().from(channels).where(eq(channels.id, id)).limit(1);
  if (!channel) return NextResponse.json({ error: "Không tìm thấy kênh" }, { status: 404 });
  if (!canViewChannel(user, { managerId: channel.managerId, status: channel.status })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const videos = await db
    .select()
    .from(channelVideos)
    .where(eq(channelVideos.channelId, id))
    .orderBy(desc(channelVideos.publishedAt))
    .limit(50);

  return NextResponse.json({ videos });
}
