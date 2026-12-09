import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { MarketsClient } from "@/components/MarketsClient";

export const dynamic = "force-dynamic";

export default async function MarketsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <AppShell user={user}>
      <MarketsClient userRole={user.role} />
    </AppShell>
  );
}
