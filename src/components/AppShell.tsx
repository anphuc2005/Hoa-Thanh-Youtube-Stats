"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Inbox,
  Globe,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  AlertTriangle,
} from "lucide-react";
import { YoutubeIcon } from "./YoutubeIcon";
import { cn } from "@/lib/utils";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";

export interface ShellUser {
  id: string;
  email: string;
  fullName: string;
  role: "admin" | "manager" | "viewer";
  canViewRevenue: boolean;
  isDemo?: boolean;
}

interface AppShellProps {
  user: ShellUser;
  children: React.ReactNode;
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Presence heartbeat every 60s for Manager Online/Offline status
  useEffect(() => {
    const ping = () => {
      fetch("/api/auth/heartbeat", { method: "POST" }).catch(() => {});
    };
    ping();
    const timer = setInterval(ping, 60_000);
    return () => clearInterval(timer);
  }, []);

  const handleDemoRoleSwitch = async (role: string) => {
    await fetch("/api/auth/heartbeat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ demoRole: role }),
    });
    router.refresh();
    window.location.reload();
  };

  const handleLogout = async () => {
    if (isSupabaseConfigured()) {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.push("/login");
    }
  };

  const navItems = [
    { href: "/", label: "Kênh YouTube", icon: YoutubeIcon },
    { href: "/pending", label: "Kho kênh chờ làm", icon: Inbox },
    { href: "/markets", label: "Thị trường", icon: Globe },
    ...(user.role === "admin"
      ? [{ href: "/admin", label: "Quản trị & Sync", icon: ShieldCheck }]
      : []),
  ];

  const roleLabels: Record<string, string> = {
    admin: "Admin",
    manager: "Quản lý kênh",
    viewer: "Chỉ xem",
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200">
      <div>
        <div className="flex items-center gap-2.5 px-4 h-14 border-b border-slate-200">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600 text-white shadow-xs">
            <YoutubeIcon className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">
              Hoa Thanh YT
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              Channel Analytics
            </p>
          </div>
        </div>

        <nav className="p-2.5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-slate-200 space-y-2.5">
        {user.isDemo && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-800 space-y-1.5">
            <div className="flex items-center gap-1.5 font-medium">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>Chế độ Demo (chưa gắn DB)</span>
            </div>
            <label className="block text-[11px] text-amber-700">
              Thử vai trò RBAC:
            </label>
            <select
              value={user.role}
              onChange={(e) => handleDemoRoleSwitch(e.target.value)}
              className="w-full rounded border border-amber-300 bg-white px-2 py-1 text-xs text-slate-800"
            >
              <option value="admin">Admin (Toàn quyền)</option>
              <option value="manager">Manager (Kênh phụ trách)</option>
              <option value="viewer">Viewer (Ẩn doanh thu)</option>
            </select>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">
              {user.fullName}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {roleLabels[user.role] ?? user.role}
            </p>
          </div>
          {!user.isDemo && (
            <button
              onClick={handleLogout}
              title="Đăng xuất"
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] h-full z-10">
            {sidebarContent}
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute top-3 right-3 p-1.5 rounded-md text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden flex items-center justify-between px-4 h-14 bg-white border-b border-slate-200 sticky top-0 z-30">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-2 -ml-2 rounded-md text-slate-600 hover:bg-slate-100"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold text-slate-900">
            Hoa Thanh YouTube Stats
          </span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
            {roleLabels[user.role]}
          </span>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
