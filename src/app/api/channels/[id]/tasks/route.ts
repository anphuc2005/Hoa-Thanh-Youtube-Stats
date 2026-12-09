import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { channels, channelTasks, users } from "@/db/schema";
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
      tasks: [
        {
          id: "t-1",
          title: "Kiểm tra bản quyền âm thanh tuần này",
          description: "Rà soát 5 video mới nhất trước khi chạy ADS",
          assigneeId: ch.managerId,
          assigneeName: ch.managerName ?? "Chưa gán",
          dueDate: new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10),
          status: "in_progress",
          createdAt: new Date().toISOString(),
        },
        {
          id: "t-2",
          title: "Cập nhật thumbnail bộ video tháng mới",
          description: null,
          assigneeId: ch.managerId,
          assigneeName: ch.managerName ?? "Chưa gán",
          dueDate: new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10),
          status: "todo",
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
    .select({
      id: channelTasks.id,
      title: channelTasks.title,
      description: channelTasks.description,
      assigneeId: channelTasks.assigneeId,
      assigneeName: users.fullName,
      dueDate: channelTasks.dueDate,
      status: channelTasks.status,
      createdAt: channelTasks.createdAt,
    })
    .from(channelTasks)
    .leftJoin(users, eq(channelTasks.assigneeId, users.id))
    .where(eq(channelTasks.channelId, id))
    .orderBy(desc(channelTasks.createdAt));

  return NextResponse.json({ tasks: rows });
}

const CreateTaskSchema = z.object({
  title: z.string().min(1),
  description: z.string().nullable().optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  status: z.enum(["todo", "in_progress", "done"]).default("todo"),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const body = await req.json();
  const parsed = CreateTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu công việc không hợp lệ" }, { status: 400 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: true, demo: true });
  }

  const db = getDb();
  const [channel] = await db.select().from(channels).where(eq(channels.id, id)).limit(1);
  if (!channel) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!canEditChannel(user, { managerId: channel.managerId })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [created] = await db
    .insert(channelTasks)
    .values({
      channelId: id,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      assigneeId: parsed.data.assigneeId ?? null,
      dueDate: parsed.data.dueDate || null,
      status: parsed.data.status,
      createdBy: user.id,
    })
    .returning();

  return NextResponse.json({ task: created });
}

const PatchTaskSchema = z.object({
  taskId: z.string().uuid(),
  status: z.enum(["todo", "in_progress", "done"]).optional(),
  title: z.string().min(1).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const body = await req.json();
  const parsed = PatchTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: true, demo: true });
  }

  const db = getDb();
  const [channel] = await db.select().from(channels).where(eq(channels.id, id)).limit(1);
  if (!channel) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!canEditChannel(user, { managerId: channel.managerId })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await db
    .update(channelTasks)
    .set({
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.title ? { title: parsed.data.title } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(channelTasks.id, parsed.data.taskId), eq(channelTasks.channelId, id)));

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const taskId = searchParams.get("taskId");
  if (!taskId) return NextResponse.json({ error: "Thiếu taskId" }, { status: 400 });

  if (!isDatabaseConfigured()) return NextResponse.json({ ok: true, demo: true });

  const db = getDb();
  const [channel] = await db.select().from(channels).where(eq(channels.id, id)).limit(1);
  if (!channel) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!canEditChannel(user, { managerId: channel.managerId })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await db
    .delete(channelTasks)
    .where(and(eq(channelTasks.id, taskId), eq(channelTasks.channelId, id)));

  return NextResponse.json({ ok: true });
}
