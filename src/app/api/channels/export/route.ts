import { NextResponse } from "next/server";
import { canUserViewRevenue, getCurrentUser } from "@/lib/auth";
import { parseFilterParams } from "@/app/api/channels/route";
import { queryChannelsWithFacets } from "@/services/channel-queries";

function csvEscape(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const filters = parseFilterParams(searchParams);
  filters.page = 1;
  filters.limit = 10000;

  const { items } = await queryChannelsWithFacets(user, filters, {
    maxLimit: 10000,
    includeLookups: false,
  });
  const showRevenue = canUserViewRevenue(user);

  const headers = [
    "STT",
    "Tên kênh",
    "Channel ID",
    "Link YouTube",
    "Người đăng ký",
    "Tổng lượt xem",
    "Video công khai",
    "View 28 ngày (phần đã có dữ liệu)",
    "Số ngày có dữ liệu",
    "Có số ước tính",
    "View ngày gần nhất",
    "Ngày số liệu",
    "Trạng thái",
    "Kiếm tiền",
    "Thị trường",
    "GA - CMS",
    "Quản lý kênh",
    "Đang chạy ADS",
    "Kết nối Google",
    ...(showRevenue ? ["Email Google kết nối"] : []),
  ];

  const rows = items.map((c, idx) => [
    idx + 1,
    c.title,
    c.youtubeChannelId,
    `https://www.youtube.com/channel/${c.youtubeChannelId}`,
    c.subscriberCount,
    c.totalViews,
    c.videoCount,
    c.views28d,
    c.views28dDays,
    c.viewsEstimated ? "Có" : "Không",
    c.latestDayViews,
    c.latestDayDate ?? "",
    c.status,
    c.monetizationStatus,
    c.marketName ?? "",
    c.cmsNetwork ?? "",
    c.managerName ?? "",
    c.isRunningAds ? "Có" : "Không",
    c.googleConnectionStatus,
    ...(showRevenue ? [c.googleEmail ?? ""] : []),
  ]);

  const csvBody = [
    headers.map(csvEscape).join(","),
    ...rows.map((r) => r.map(csvEscape).join(",")),
  ].join("\r\n");

  // UTF-8 BOM so Microsoft Excel renders Vietnamese diacritics properly
  const bom = "\uFEFF";
  return new NextResponse(bom + csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="youtube-channels-${new Date()
        .toISOString()
        .slice(0, 10)}.csv"`,
    },
  });
}
