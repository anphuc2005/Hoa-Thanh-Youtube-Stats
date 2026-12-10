import { NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { runCronSyncBatch } from "@/services/channel-sync";

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");
  const hasValidCronSecret = Boolean(secret && authHeader === `Bearer ${secret}`);

  if (!hasValidCronSecret) {
    const user = await getCurrentUser();
    if (!user || user.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: true, demo: true, processed: 0 });
  }

  const { searchParams } = new URL(req.url);
  const batchSize = Math.min(50, Math.max(1, Number(searchParams.get("batch") ?? 20)));

  const summary = await runCronSyncBatch(batchSize);
  return NextResponse.json({ ok: true, ...summary });
}

export async function GET(req: Request) {
  return POST(req);
}
