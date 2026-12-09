import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { channelResources, channels } from "@/db/schema";
import { canEditChannel, canViewChannel, getCurrentUser } from "@/lib/auth";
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
      resources: [
        {
          id: "r-1",
          title: "Thư mục Source Video Gốc",
          category: "drive",
          url: ch.driveUrl ?? "https://drive.google.com",
          note: "Chứa raw footage & project Premiere",
          createdAt: new Date().toISOString(),
        },
        {
          id: "r-2",
          title: "Template Thumbnail Canva",
          category: "canva",
          url: ch.canvaUrl ?? "https://canva.com",
          note: "Bộ font và khung thumbnail chuẩn kênh",
          createdAt: new Date().toISOString(),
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
    .select()
    .from(channelResources)
    .where(eq(channelResources.channelId, id))
    .orderBy(desc(channelResources.createdAt));

  return NextResponse.json({ resources: rows });
}

const CreateResourceSchema = z.object({
  title: z.string().min(1),
  category: z.enum(["drive", "canva", "sheet", "doc", "folder", "other"]).default("drive"),
  url: z.string().url("URL không hợp lệ"),
  note: z.string().nullable().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const body = await req.json();
  const parsed = CreateResourceSchema.safeParse(body);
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
  if (!canEditChannel(user, { managerId: channel.managerId })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [created] = await db
    .insert(channelResources)
    .values({
      channelId: id,
      title: parsed.data.title,
      category: parsed.data.category,
      url: parsed.data.url,
      note: parsed.data.note ?? null,
      createdBy: user.id,
    })
    .returning();

  return NextResponse.json({ resource: created });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const resourceId = searchParams.get("resourceId");
  if (!resourceId) return NextResponse.json({ error: "Thiếu resourceId" }, { status: 400 });

  if (!isDatabaseConfigured()) return NextResponse.json({ ok: true, demo: true });

  const db = getDb();
  const [channel] = await db.select().from(channels).where(eq(channels.id, id)).limit(1);
  if (!channel) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!canEditChannel(user, { managerId: channel.managerId })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await db
    .delete(channelResources)
    .where(and(eq(channelResources.id, resourceId), eq(channelResources.channelId, id)));

  return NextResponse.json({ ok: true });
}
