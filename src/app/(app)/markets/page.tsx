import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { MarketsClient } from "@/components/MarketsClient";

export const dynamic = "force-dynamic";

export default async function MarketsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return <MarketsClient userRole={user.role} />;
}
