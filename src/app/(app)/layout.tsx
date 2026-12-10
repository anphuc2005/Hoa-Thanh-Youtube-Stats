import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";

export const dynamic = "force-dynamic";

/**
 * Shared layout for all signed-in pages. Because layouts persist across
 * client-side navigation, the sidebar (and its presence heartbeat) stays
 * mounted when switching between Kênh YouTube / Kho chờ làm / Thị trường /
 * Quản trị — only the page content re-renders.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return <AppShell user={user}>{children}</AppShell>;
}
