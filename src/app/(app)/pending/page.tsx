import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ChannelsWorkspace } from "@/components/ChannelsWorkspace";

export const dynamic = "force-dynamic";

export default async function PendingChannelsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <Suspense fallback={null}>
      <ChannelsWorkspace initialUser={user} pendingMode />
    </Suspense>
  );
}
