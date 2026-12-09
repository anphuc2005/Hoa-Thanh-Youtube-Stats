import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { channelComments, channels, users } from "@/db/schema";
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
    if (!ch) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({
      comments: [
        {
          id: "c-1",
          authorName: "Nguyễn Văn An (Admin)",
          authorRole: "admin",
          content: "RPM tuần này tăng tốt, nhớ gia hạn lại kết nối Google trước thứ 6 nhé.",
          createdAt: new Date(Date.now() - 3600_000 * 5).toISOString(),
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
      id: channelComments.id,
      content: channelComments.content,
      createdAt: channelComments.createdAt,
      authorName: users.fullName,
      authorRole: users.role,
    })
    .from(channelComments)
    .leftJoin(users, eq(channelComments.authorId, users.id))
    .where(eq(channelComments.channelId, id))
    .orderBy(desc(channelComments.createdAt));

  return NextResponse.json({ comments: rows });
}

const CreateCommentSchema = z.object({
  content: z.string().min(1, "Nội dung bình luận không được trống").max(2000),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role === "viewer") {
    return NextResponse.json({ error: "Viewer không có quyền bình luận" }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await req.json();
  const parsed = CreateCommentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" },
      { status: 400 }
    );
  }

  if (!isDatabaseConfigured()) return NextResponse.json({ ok: true, demo: true });

  const db = getDb();
  const [channel] = await db.select().from(channels).where(eq(channels.id, id)).limit(1);
  if (!channel) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!canViewChannel(user, { managerId: channel.managerId, status: channel.status })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [created] = await db
    .insert(channelComments)
    .values({
      channelId: id,
      authorId: user.id,
      content: parsed.data.content,
    })
    .returning();

  return NextResponse.json({ comment: created });
}
