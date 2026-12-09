export const CHANNEL_STATUSES = [
  "Chưa Làm",
  "Đang Làm",
  "Đang ngâm",
  "Đang theo dõi",
  "Die Kênh",
  "Mất thông tin đăng nhập",
  "Thu Hồi",
] as const;

export const MONETIZATION_STATUSES = [
  "Bật Kiếm Tiền",
  "Chưa Đủ Điều Kiện",
  "Đang Xét Duyệt",
  "Tắt Kiếm Tiền",
  "Chưa gán",
] as const;

export const CREATION_STATUSES = [
  "Chưa tạo kênh",
  "Đã tạo kênh",
  "Chưa gán",
] as const;

export const OWNERSHIP_TYPES = [
  "Đối tác",
  "Nội bộ",
  "Chưa gán",
] as const;

export const GROUP_BY_OPTIONS = [
  { value: "none", label: "Không gom nhóm" },
  { value: "manager", label: "Quản lý kênh" },
  { value: "status", label: "Trạng thái" },
  { value: "monetization", label: "Kiếm tiền" },
  { value: "creation", label: "Tạo kênh" },
  { value: "ownership", label: "Quyền sở hữu" },
] as const;

export const OVERVIEW_PRESETS = [
  { value: "28d", label: "28 ngày qua" },
  { value: "month", label: "Tháng này" },
  { value: "quarter", label: "Quý này" },
  { value: "year", label: "Năm này" },
  { value: "custom", label: "Tùy chọn" },
] as const;

export const ANALYTICS_PRESETS = [
  { value: "28d", label: "28 ngày gần nhất" },
  { value: "90d", label: "90 ngày gần nhất" },
  { value: "custom", label: "Tùy chọn" },
] as const;

export const RESOURCE_CATEGORIES = [
  { value: "drive", label: "Google Drive" },
  { value: "canva", label: "Canva" },
  { value: "sheet", label: "Google Sheet" },
  { value: "doc", label: "Tài liệu" },
  { value: "folder", label: "Thư mục" },
  { value: "other", label: "Khác" },
] as const;

export const TASK_STATUSES = [
  { value: "todo", label: "Cần làm" },
  { value: "in_progress", label: "Đang làm" },
  { value: "done", label: "Hoàn thành" },
] as const;

export const STATUS_BADGE_MAP: Record<string, string> = {
  "Đang Làm": "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Chưa Làm": "bg-slate-100 text-slate-700 border-slate-200",
  "Đang ngâm": "bg-amber-50 text-amber-700 border-amber-200",
  "Đang theo dõi": "bg-sky-50 text-sky-700 border-sky-200",
  "Die Kênh": "bg-rose-50 text-rose-700 border-rose-200",
  "Mất thông tin đăng nhập": "bg-orange-50 text-orange-700 border-orange-200",
  "Thu Hồi": "bg-purple-50 text-purple-700 border-purple-200",
};

export const MONETIZATION_BADGE_MAP: Record<string, string> = {
  "Bật Kiếm Tiền": "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Chưa Đủ Điều Kiện": "bg-slate-100 text-slate-600 border-slate-200",
  "Đang Xét Duyệt": "bg-blue-50 text-blue-700 border-blue-200",
  "Tắt Kiếm Tiền": "bg-rose-50 text-rose-700 border-rose-200",
  "Chưa gán": "bg-zinc-50 text-zinc-500 border-zinc-200",
};

export const DEFAULT_USD_TO_VND = 25450;
