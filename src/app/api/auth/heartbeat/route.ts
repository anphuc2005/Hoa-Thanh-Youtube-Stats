import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isDatabaseConfigured()) {
    const body = (await req.json().catch(() => ({}))) as { demoRole?: string };
    const res = NextResponse.json({ ok: true, demo: true });
    if (body.demoRole && ["admin", "manager", "viewer"].includes(body.demoRole)) {
      res.cookies.set("demo_role", body.demoRole, { path: "/" });
    }
    return res;
  }

  const db = getDb();
  await db
    .update(users)
    .set({ lastSeenAt: new Date(), updatedAt: new Date() })
    .where(eq(users.id, user.id));

  return NextResponse.json({ ok: true });
}
