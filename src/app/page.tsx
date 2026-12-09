import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { ChannelsWorkspace } from "@/components/ChannelsWorkspace";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  return (
    <AppShell user={user}>
      <Suspense fallback={<div className="p-8 text-sm text-slate-500">Đang tải...</div>}>
        <ChannelsWorkspace initialUser={user} />
      </Suspense>
    </AppShell>
  );
}
