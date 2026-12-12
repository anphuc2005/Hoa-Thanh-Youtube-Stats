import { eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { channelAuditLogs, channels, markets, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { normalizeVietnamese } from "@/lib/utils";
import { parseYouTubeLinks } from "@/lib/youtube-parser";
import {
  queryChannelsWithFacets,
  type ChannelFilterInput,
} from "@/services/channel-queries";
import { savePublicStats } from "@/services/public-stats";
import { syncChannelVideos } from "@/services/channel-sync";
import { resolveYouTubeChannels } from "@/services/youtube-data";

export function parseFilterParams(searchParams: URLSearchParams): ChannelFilterInput {
  const splitParam = (key: string) => {
    const all = searchParams.getAll(key);
    return all
      .flatMap((v) => v.split(","))
      .map((s) => s.trim())
      .filter(Boolean);
  };

  return {
    search: searchParams.get("search") ?? undefined,
    statuses: splitParam("status"),
    monetizations: splitParam("monetization"),
    creations: splitParam("creation"),
    marketId: searchParams.get("marketId") ?? undefined,
    pendingOnly: searchParams.get("pendingOnly") === "true",
    sortBy: searchParams.get("sortBy") ?? "24h",
    sortDir: searchParams.get("sortDir") === "asc" ? "asc" : "desc",
    page: Number(searchParams.get("page") ?? 1),
    limit: Number(searchParams.get("limit") ?? 100),
  };
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const filters = parseFilterParams(searchParams);
  const data = await queryChannelsWithFacets(user, filters);

  return NextResponse.json({
    ...data,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      canViewRevenue: user.canViewRevenue,
      isDemo: user.isDemo ?? false,
    },
  });
}

const AddChannelsSchema = z.object({
  linksText: z.string().min(1, "Vui lòng nhập ít nhất 1 link hoặc ID kênh"),
  status: z.string().default("Chưa Làm"),
  monetizationStatus: z.string().default("Chưa gán"),
  creationStatus: z.string().default("Đã tạo kênh"),
  marketId: z.string().uuid().nullable().optional(),
  managerId: z.string().uuid().nullable().optional(),
  cmsNetwork: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role === "viewer") {
    return NextResponse.json({ error: "Không có quyền thêm kênh" }, { status: 403 });
  }

  const body = await req.json();
  const parsedBody = AddChannelsSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: parsedBody.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" },
      { status: 400 }
    );
  }

  const targets = parseYouTubeLinks(parsedBody.data.linksText);
  if (targets.length === 0) {
    return NextResponse.json(
      { error: "Không nhận diện được link hoặc Channel ID YouTube hợp lệ" },
      { status: 400 }
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      addedCount: targets.length,
      skippedDuplicates: 0,
      failed: [],
      demo: true,
      message: `Demo Mode: Đã nhận diện ${targets.length} link kênh. Kết nối DATABASE_URL & YOUTUBE_API_KEY để lưu vào PostgreSQL.`,
    });
  }

  if (!process.env.YOUTUBE_API_KEY) {
    return NextResponse.json(
      { error: "Chưa cấu hình YOUTUBE_API_KEY để tra cứu thông tin kênh từ link" },
      { status: 400 }
    );
  }

  const observedAt = new Date();
  const { resolved, failed } = await resolveYouTubeChannels(targets);
  if (resolved.length === 0) {
    return NextResponse.json(
      {
        error: "Không lấy được thông tin kênh nào từ các link đã nhập",
        failed,
      },
      { status: 400 }
    );
  }

  const db = getDb();
  const existingRows = await db
    .select({ youtubeChannelId: channels.youtubeChannelId })
    .from(channels)
    .where(
      inArray(
        channels.youtubeChannelId,
        resolved.map((r) => r.youtubeChannelId)
      )
    );
  const existingSet = new Set(existingRows.map((r) => r.youtubeChannelId));

  let marketName = "";
  if (parsedBody.data.marketId) {
    const [m] = await db
      .select({ name: markets.name })
      .from(markets)
      .where(eq(markets.id, parsedBody.data.marketId))
      .limit(1);
    marketName = m?.name ?? "";
  }

  const effectiveManagerId =
    user.role === "manager" ? user.id : parsedBody.data.managerId ?? null;
  let managerName = "";
  if (effectiveManagerId) {
    const [u] = await db
      .select({ fullName: users.fullName })
      .from(users)
      .where(eq(users.id, effectiveManagerId))
      .limit(1);
    managerName = u?.fullName ?? "";
  }

  const toInsert = resolved.filter((r) => !existingSet.has(r.youtubeChannelId));
  let addedCount = 0;
  const warnings: string[] = [];

  for (const ch of toInsert) {
    const searchText = normalizeVietnamese(
      `${ch.title} ${ch.youtubeChannelId} ${ch.customUrl ?? ""} ${marketName} ${managerName}`
    );
    const [inserted] = await db
      .insert(channels)
      .values({
        youtubeChannelId: ch.youtubeChannelId,
        title: ch.title,
        searchText,
        avatarUrl: ch.avatarUrl,
        customUrl: ch.customUrl,
        subscriberCount: ch.subscriberCount,
        subscriberCountHidden: ch.subscriberCountHidden,
        videoCount: ch.videoCount,
        totalViews: ch.totalViews,
        status: parsedBody.data.status,
        monetizationStatus: parsedBody.data.monetizationStatus,
        creationStatus: parsedBody.data.creationStatus,
        marketId: parsedBody.data.marketId ?? null,
        managerId: effectiveManagerId,
        managerAssignedAt: effectiveManagerId
          ? new Date().toISOString().slice(0, 10)
          : null,
        cmsNetwork: parsedBody.data.cmsNetwork ?? null,
        notes: parsedBody.data.notes ?? null,
      })
      .returning({ id: channels.id });

    if (inserted) {
      addedCount++;
      await savePublicStats(inserted.id, ch, observedAt);
      try {
        await syncChannelVideos(inserted.id, ch.youtubeChannelId, ch.uploadsPlaylistId);
      } catch {
        warnings.push(`${ch.title}: đã lưu số liệu kênh; chưa tải được video, sẽ thử lại khi đồng bộ.`);
      }
      await db.insert(channelAuditLogs).values({
        channelId: inserted.id,
        actorId: user.id,
        action: "Thêm kênh qua Paste Link",
        changes: {
          youtubeChannelId: { from: null, to: ch.youtubeChannelId },
          status: { from: null, to: parsedBody.data.status },
        },
      });
    }
  }

  return NextResponse.json({
    addedCount,
    warnings,
    skippedDuplicates: resolved.length - toInsert.length,
    failed,
  });
}
