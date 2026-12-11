import { normalizeVietnamese } from "@/lib/utils";

export interface DemoChannel {
  id: string;
  youtubeChannelId: string;
  title: string;
  searchText: string;
  avatarUrl: string | null;
  customUrl: string | null;
  subscriberCount: number;
  videoCount: number;
  totalViews: number;
  status: string;
  monetizationStatus: string;
  creationStatus: string;
  marketId: string | null;
  marketName: string | null;
  marketColor: string | null;
  cmsNetwork: string | null;
  managerId: string | null;
  managerName: string | null;
  managerOnline: boolean;
  managerAssignedAt: string | null;
  managedSince: string | null;
  notes: string | null;
  isRunningAds: boolean;
  accountEmail: string | null;
  accountPassword: string | null;
  recoveryEmail: string | null;
  twoFactorSecret: string | null;
  views28d: number;
  latestDayViews: number;
  latestDayDate: string | null;
  sparkline28d: number[];
  googleConnectionStatus: "connected" | "expiring_soon" | "expired" | "disconnected";
  googleEmail: string | null;
  refreshTokenExpiresAt: string | null;
}

export interface DemoMarket {
  id: string;
  name: string;
  slug: string;
  description: string;
  color: string;
}

function generateSparkline(base: number, variance: number, seed: number): number[] {
  const arr: number[] = [];
  for (let i = 0; i < 28; i++) {
    const wave = Math.sin((i + seed) * 0.45) * variance + Math.cos(i * 0.25) * (variance * 0.4);
    arr.push(Math.max(100, Math.round(base + wave + i * (base * 0.01))));
  }
  return arr;
}

export const DEMO_MARKETS: DemoMarket[] = [
  { id: "m-1", name: "Nhạc Chill / Lofi", slug: "nhac-chill-lofi", description: "Kênh nhạc không lời, Lofi US/Global", color: "#6366f1" },
  { id: "m-2", name: "Phim & Tóm Tắt", slug: "phim-tom-tat", description: "Review phim, recap nội dung Việt & Global", color: "#ec4899" },
  { id: "m-3", name: "Tin Tức & Tài Chính", slug: "tin-tuc-tai-chinh", description: "Phân tích kinh tế, công nghệ", color: "#10b981" },
  { id: "m-4", name: "Kids & Hoạt Hình", slug: "kids-hoat-hinh", description: "Nội dung thiếu nhi đa ngôn ngữ", color: "#f59e0b" },
];

export const DEMO_USERS_LIST = [
  {
    id: "00000000-0000-0000-0000-000000000001",
    email: "admin@hoathanh.local",
    fullName: "Nguyễn Văn An",
    role: "admin",
    canViewRevenue: true,
    online: true,
  },
  {
    id: "00000000-0000-0000-0000-000000000002",
    email: "manager@hoathanh.local",
    fullName: "Trần Thị Bình",
    role: "manager",
    canViewRevenue: true,
    online: true,
  },
  {
    id: "00000000-0000-0000-0000-000000000004",
    email: "phuc@hoathanh.local",
    fullName: "Phạm Hoàng Phúc",
    role: "manager",
    canViewRevenue: true,
    online: false,
  },
];

const today = new Date();
const fmt = (daysAgo: number) => {
  const d = new Date(today);
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
};

export const DEMO_CHANNELS: DemoChannel[] = [
  {
    id: "ch-1",
    youtubeChannelId: "UC_Demo_Lofi_001",
    title: "Hoa Thanh Lofi Beats",
    searchText: normalizeVietnamese("Hoa Thanh Lofi Beats UC_Demo_Lofi_001 Nhạc Chill / Lofi Trần Thị Bình"),
    avatarUrl: null,
    customUrl: "@hoathanhlofi",
    subscriberCount: 284000,
    videoCount: 412,
    totalViews: 48200000,
    status: "Đang Làm",
    monetizationStatus: "Bật Kiếm Tiền",
    creationStatus: "Đã tạo kênh",
    marketId: "m-1",
    marketName: "Nhạc Chill / Lofi",
    marketColor: "#6366f1",
    cmsNetwork: "GA Hoa Thanh 01",
    managerId: "00000000-0000-0000-0000-000000000002",
    managerName: "Trần Thị Bình",
    managerOnline: true,
    managerAssignedAt: "2025-04-10",
    managedSince: "2025-04-01",
    notes: "Tập trung đẩy Shorts kết hợp Live 24/7.",
    isRunningAds: true,
    accountEmail: "hoathanh.lofi01@gmail.com",
    accountPassword: "DemoPassword@2026",
    recoveryEmail: "backup.hoathanh@gmail.com",
    twoFactorSecret: "JBSWY3DPEHPK3PXP",
    views28d: 1842000,
    latestDayViews: 71400,
    latestDayDate: fmt(2),
    sparkline28d: generateSparkline(62000, 12000, 1),
    googleConnectionStatus: "connected",
    googleEmail: "hoathanh.lofi01@gmail.com",
    refreshTokenExpiresAt: new Date(Date.now() + 5 * 86400_000).toISOString(),
  },
  {
    id: "ch-2",
    youtubeChannelId: "UC_Demo_Film_002",
    title: "Góc Review Phim Hay",
    searchText: normalizeVietnamese("Góc Review Phim Hay UC_Demo_Film_002 Phim & Tóm Tắt Trần Thị Bình"),
    avatarUrl: null,
    customUrl: "@gocreviewphim",
    subscriberCount: 152300,
    videoCount: 198,
    totalViews: 22900000,
    status: "Đang Làm",
    monetizationStatus: "Bật Kiếm Tiền",
    creationStatus: "Đã tạo kênh",
    marketId: "m-2",
    marketName: "Phim & Tóm Tắt",
    marketColor: "#ec4899",
    cmsNetwork: "GA Hoa Thanh 02",
    managerId: "00000000-0000-0000-0000-000000000002",
    managerName: "Trần Thị Bình",
    managerOnline: true,
    managerAssignedAt: "2025-08-15",
    managedSince: "2025-08-01",
    notes: "Cảnh báo token sắp hết hạn 7 ngày.",
    isRunningAds: false,
    accountEmail: "reviewphim.channel@gmail.com",
    accountPassword: "FilmChannel#99",
    recoveryEmail: "recovery.film@gmail.com",
    twoFactorSecret: "NB2W45DFOIZA45DF",
    views28d: 965000,
    latestDayViews: 38200,
    latestDayDate: fmt(2),
    sparkline28d: generateSparkline(34000, 8500, 3),
    googleConnectionStatus: "expiring_soon",
    googleEmail: "reviewphim.channel@gmail.com",
    refreshTokenExpiresAt: new Date(Date.now() + 18 * 3600_000).toISOString(),
  },
  {
    id: "ch-3",
    youtubeChannelId: "UC_Demo_Fin_003",
    title: "Tài Chính Thông Minh 360",
    searchText: normalizeVietnamese("Tài Chính Thông Minh 360 UC_Demo_Fin_003 Tin Tức & Tài Chính Phạm Hoàng Phúc"),
    avatarUrl: null,
    customUrl: "@taichinh360",
    subscriberCount: 64200,
    videoCount: 95,
    totalViews: 5400000,
    status: "Đang theo dõi",
    monetizationStatus: "Đang Xét Duyệt",
    creationStatus: "Đã tạo kênh",
    marketId: "m-3",
    marketName: "Tin Tức & Tài Chính",
    marketColor: "#10b981",
    cmsNetwork: null,
    managerId: "00000000-0000-0000-0000-000000000004",
    managerName: "Phạm Hoàng Phúc",
    managerOnline: false,
    managerAssignedAt: "2026-01-12",
    managedSince: "2026-01-10",
    notes: "Chưa kết nối Google OAuth, đang theo dõi qua link.",
    isRunningAds: false,
    accountEmail: "taichinh360.yt@gmail.com",
    accountPassword: null,
    recoveryEmail: null,
    twoFactorSecret: null,
    views28d: 184000,
    latestDayViews: 8400,
    latestDayDate: fmt(1),
    sparkline28d: generateSparkline(6500, 1800, 5),
    googleConnectionStatus: "disconnected",
    googleEmail: null,
    refreshTokenExpiresAt: null,
  },
  {
    id: "ch-4",
    youtubeChannelId: "UC_Demo_Kids_004",
    title: "Wonder Kids Animation",
    searchText: normalizeVietnamese("Wonder Kids Animation UC_Demo_Kids_004 Kids & Hoạt Hình"),
    avatarUrl: null,
    customUrl: "@wonderkidsanim",
    subscriberCount: 12400,
    videoCount: 24,
    totalViews: 890000,
    status: "Chưa Làm",
    monetizationStatus: "Chưa Đủ Điều Kiện",
    creationStatus: "Đã tạo kênh",
    marketId: "m-4",
    marketName: "Kids & Hoạt Hình",
    marketColor: "#f59e0b",
    cmsNetwork: null,
    managerId: null,
    managerName: null,
    managerOnline: false,
    managerAssignedAt: null,
    managedSince: null,
    notes: "Kênh mới tạo trong kho chờ làm.",
    isRunningAds: false,
    accountEmail: null,
    accountPassword: null,
    recoveryEmail: null,
    twoFactorSecret: null,
    views28d: 42000,
    latestDayViews: 1900,
    latestDayDate: fmt(1),
    sparkline28d: generateSparkline(1500, 450, 7),
    googleConnectionStatus: "disconnected",
    googleEmail: null,
    refreshTokenExpiresAt: null,
  },
];

export function buildDemoChannelAnalytics(channel: DemoChannel, days: number) {
  const isConnected =
    channel.googleConnectionStatus === "connected" ||
    channel.googleConnectionStatus === "expiring_soon";
  const series = [];
  const baseViews = Math.max(500, Math.round(channel.views28d / 28));
  const rate = 25450;

  for (let i = days - 1; i >= 0; i--) {
    const dateStr = fmt(i + 1);
    const wave = Math.sin(i * 0.35) * (baseViews * 0.22);
    const views = isConnected ? Math.max(100, Math.round(baseViews + wave)) : 0;
    const watchTimeMinutes = isConnected ? Math.round(views * 3.8) : 0;
    const subscribersNet = isConnected ? Math.max(1, Math.round(views * 0.0025)) : 0;
    const revenueUsd =
      isConnected && channel.monetizationStatus === "Bật Kiếm Tiền"
        ? Number(((views / 1000) * 1.45).toFixed(2))
        : 0;
    const revenueVnd = Math.round(revenueUsd * rate);
    const rpmVnd = views > 0 ? Math.round((revenueVnd / views) * 1000) : 0;

    series.push({
      metricDate: dateStr,
      views,
      watchTimeMinutes,
      subscribersNet,
      revenueUsd,
      revenueVnd,
      rpmVnd,
      avgViewDurationSec: isConnected ? 228 : 0,
    });
  }

  const monthly12 = [];
  for (let m = 11; m >= 0; m--) {
    const d = new Date(today.getFullYear(), today.getMonth() - m, 1);
    const ym = `${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
    const usd =
      isConnected && channel.monetizationStatus === "Bật Kiếm Tiền"
        ? Number((2200 + Math.sin(m) * 450 + (12 - m) * 110).toFixed(2))
        : 0;
    monthly12.push({
      month: ym,
      revenueUsd: usd,
      revenueVnd: Math.round(usd * rate),
    });
  }

  return { series, monthly12, exchangeRate: rate };
}
