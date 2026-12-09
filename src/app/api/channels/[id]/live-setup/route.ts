import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { channelLiveSetups, channels } from "@/db/schema";
import {
  canEditChannel,
  canViewChannel,
  canViewStreamKey,
  getCurrentUser,
} from "@/lib/auth";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/crypto";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const allowKey = canViewStreamKey(user);

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      allowStreamKey: allowKey,
      setup: {
        streamUrl: "rtmp://a.rtmp.youtube.com/live2",
        streamKeyMasked: allowKey ? "xxxx-demo-key-9812" : "••••••••",
        resolutionPreset: "1080p60",
        checklist: [
          { id: "1", label: "Kiểm tra bản quyền nhạc nền 24/7", checked: true },
          { id: "2", label: "Bật DVR & Độ trễ thấp", checked: false },
        ],
        notes: "Sử dụng OBS bitrate 6000 Kbps.",
      },
    });
  }

  const db = getDb();
  const [channel] = await db.select().from(channels).where(eq(channels.id, id)).limit(1);
  if (!channel) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!canViewChannel(user, { managerId: channel.managerId, status: channel.status })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [setup] = await db
    .select()
    .from(channelLiveSetups)
    .where(eq(channelLiveSetups.channelId, id))
    .limit(1);

  let streamKeyPlain = "";
  let streamKeyMasked = "";
  if (setup?.encryptedStreamKey) {
    try {
      const decrypted = decryptSecret(setup.encryptedStreamKey);
      streamKeyMasked = maskSecret(decrypted);
      if (allowKey) streamKeyPlain = decrypted;
    } catch {
      streamKeyMasked = "••••";
    }
  }

  return NextResponse.json({
    allowStreamKey: allowKey,
    setup: setup
      ? {
          streamUrl: setup.streamUrl ?? "",
          streamKey: allowKey ? streamKeyPlain : "",
          streamKeyMasked,
          resolutionPreset: setup.resolutionPreset ?? "1080p60",
          checklist: setup.checklist ?? [],
          notes: setup.notes ?? "",
          updatedAt: setup.updatedAt,
        }
      : {
          streamUrl: "rtmp://a.rtmp.youtube.com/live2",
          streamKey: "",
          streamKeyMasked: "",
          resolutionPreset: "1080p60",
          checklist: [],
          notes: "",
        },
  });
}

const LiveSetupSchema = z.object({
  streamUrl: z.string().nullable().optional(),
  streamKey: z.string().nullable().optional(),
  resolutionPreset: z.string().nullable().optional(),
  checklist: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        checked: z.boolean(),
      })
    )
    .optional(),
  notes: z.string().nullable().optional(),
});

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const body = await req.json();
  const parsed = LiveSetupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu Live Setup không hợp lệ" }, { status: 400 });
  }

  if (!isDatabaseConfigured()) return NextResponse.json({ ok: true, demo: true });

  const db = getDb();
  const [channel] = await db.select().from(channels).where(eq(channels.id, id)).limit(1);
  if (!channel) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!canEditChannel(user, { managerId: channel.managerId })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [existing] = await db
    .select()
    .from(channelLiveSetups)
    .where(eq(channelLiveSetups.channelId, id))
    .limit(1);

  const encryptedStreamKey =
    parsed.data.streamKey && parsed.data.streamKey.trim().length > 0
      ? encryptSecret(parsed.data.streamKey.trim())
      : existing?.encryptedStreamKey ?? null;

  await db
    .insert(channelLiveSetups)
    .values({
      channelId: id,
      streamUrl: parsed.data.streamUrl ?? null,
      encryptedStreamKey,
      resolutionPreset: parsed.data.resolutionPreset ?? "1080p60",
      checklist: parsed.data.checklist ?? [],
      notes: parsed.data.notes ?? null,
      updatedBy: user.id,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: channelLiveSetups.channelId,
      set: {
        streamUrl: parsed.data.streamUrl ?? null,
        encryptedStreamKey,
        resolutionPreset: parsed.data.resolutionPreset ?? "1080p60",
        checklist: parsed.data.checklist ?? [],
        notes: parsed.data.notes ?? null,
        updatedBy: user.id,
        updatedAt: new Date(),
      },
    });

  return NextResponse.json({ ok: true });
}
