import { count, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb, isDatabaseConfigured } from "@/db";
import { users } from "@/db/schema";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";

export type UserRole = "admin" | "manager" | "viewer";

export interface AppUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  role: UserRole;
  canViewRevenue: boolean;
  isDemo?: boolean;
}

const DEMO_USERS: Record<string, AppUser> = {
  admin: {
    id: "00000000-0000-0000-0000-000000000001",
    email: "admin@hoathanh.local",
    fullName: "Nguyễn Văn An (Admin)",
    avatarUrl: null,
    role: "admin",
    canViewRevenue: true,
    isDemo: true,
  },
  manager: {
    id: "00000000-0000-0000-0000-000000000002",
    email: "manager@hoathanh.local",
    fullName: "Trần Thị Bình (Manager)",
    avatarUrl: null,
    role: "manager",
    canViewRevenue: true,
    isDemo: true,
  },
  viewer: {
    id: "00000000-0000-0000-0000-000000000003",
    email: "viewer@hoathanh.local",
    fullName: "Lê Minh Châu (Viewer)",
    avatarUrl: null,
    role: "viewer",
    canViewRevenue: false,
    isDemo: true,
  },
};

export async function getCurrentUser(): Promise<AppUser | null> {
  if (!isDatabaseConfigured() || !isSupabaseConfigured()) {
    const cookieStore = await cookies();
    const demoRole = cookieStore.get("demo_role")?.value ?? "admin";
    return DEMO_USERS[demoRole] ?? DEMO_USERS.admin;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser || !authUser.email) {
    return null;
  }

  const db = getDb();
  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.id, authUser.id))
    .limit(1);

  if (existing) {
    return {
      id: existing.id,
      email: existing.email,
      fullName: existing.fullName,
      avatarUrl: existing.avatarUrl,
      role: (existing.role as UserRole) ?? "manager",
      canViewRevenue: existing.canViewRevenue,
    };
  }

  // First user registered automatically becomes admin
  const [{ total }] = await db.select({ total: count() }).from(users);
  const assignedRole: UserRole = total === 0 ? "admin" : "manager";
  const fullName =
    (authUser.user_metadata?.full_name as string | undefined) ||
    authUser.email.split("@")[0];

  const [created] = await db
    .insert(users)
    .values({
      id: authUser.id,
      email: authUser.email,
      fullName,
      avatarUrl: (authUser.user_metadata?.avatar_url as string | undefined) ?? null,
      role: assignedRole,
      canViewRevenue: assignedRole === "admin",
      lastSeenAt: new Date(),
    })
    .onConflictDoNothing()
    .returning();

  const row = created;
  if (!row) return null;

  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    avatarUrl: row.avatarUrl,
    role: row.role as UserRole,
    canViewRevenue: row.canViewRevenue,
  };
}

export function canViewAllChannels(user: AppUser): boolean {
  return user.role === "admin";
}

export function canViewChannel(
  user: AppUser,
  channel: { managerId: string | null; status: string }
): boolean {
  if (user.role === "admin") return true;
  if (channel.managerId === user.id) return true;
  if (user.role === "manager" && (channel.status === "Chưa Làm" || channel.managerId === null)) {
    return true; // Kho kênh chờ làm
  }
  return false;
}

export function canEditChannel(
  user: AppUser,
  channel: { managerId: string | null }
): boolean {
  if (user.role === "admin") return true;
  if (user.role === "manager" && channel.managerId === user.id) return true;
  return false;
}

export function canUserViewRevenue(user: AppUser): boolean {
  if (user.role === "admin") return true;
  if (user.role === "viewer") return false;
  return user.canViewRevenue;
}

export function canViewStreamKey(user: AppUser): boolean {
  return user.role === "admin" || user.role === "manager";
}
