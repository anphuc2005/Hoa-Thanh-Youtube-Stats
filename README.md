# Hoa Thanh YouTube Stats

Website quản lý và thống kê hệ thống kênh YouTube, triển khai theo mô hình tiết kiệm **\$0/tháng** (Next.js App Router + Supabase PostgreSQL & Auth + Vercel Hobby + GitHub Actions Cron).

## 1. Tính năng chính đã triển khai

- **Danh sách kênh (`/`)**: Chế độ **Dạng bảng** & **Dạng thẻ**, biểu đồ thu nhỏ **Sparkline 28 ngày**, cột **Ngày gần nhất** (ngày báo cáo, không phải realtime 24 giờ), tìm kiếm tiếng Việt không dấu, bộ lọc đa điều kiện kèm **bộ đếm số lượng bản ghi thực tế**, gom nhóm theo *Quản lý kênh (kèm trạng thái Online/Offline)* / *Trạng thái* / *Kiếm tiền* / *Tạo kênh* / *Quyền sở hữu*, sắp xếp cột, **Xuất CSV/Excel**.
- **Thêm kênh bằng Paste Link**: Dán 1 link hoặc hàng loạt nhiều dòng link (`@handle`, `/channel/UC...`, `/c/...`, link video bất kỳ) kèm gán sẵn *Trạng thái, Thị trường, Người phụ trách* cho cả lô.
- **Biểu đồ tổng quan**: Tổng hợp Tổng lượt xem & Tổng doanh thu (VND) theo **đúng bộ lọc đang chọn** với các kỳ `28 ngày qua`, `Tháng này`, `Quý này`, `Năm này`, `Tùy chọn`.
- **Chi tiết kênh (8 Tabs)**:
  - **Analytics**: 6 KPI (`Lượt xem`, `Giờ xem`, `Người đăng ký`, `Doanh thu ước tính`, `RPM trung bình`, `Thời lượng xem TB`), chuyển đổi chỉ số biểu đồ, báo cáo riêng **Doanh thu 12 tháng gần nhất (VND/USD)**, nút **Kết nối / Ngắt kết nối Google** kèm cảnh báo hết hạn token 7 ngày (Testing Mode).
  - **Video**: 50 video mới nhất, nút phát video nhúng & link YouTube.
  - **Thông tin, Công việc, Tài nguyên & Thư mục, Live Setup (mã hóa Stream Key AES-256-GCM), Thảo luận, Lịch sử**.
- **Kho kênh chờ làm (`/pending`)**, **Thị trường (`/markets`)**, **Quản trị & Sync Logs (`/admin`)** với **RBAC** (`Admin`, `Manager`, `Viewer` + cờ `can_view_revenue`).

---

## 2. Chạy thử ngay trên máy (Demo Mode hoặc Full DB)

```bash
npm install
npm run dev
```

Nếu chưa tạo file `.env.local`, hệ thống tự động chạy **Chế độ Demo** với dữ liệu mẫu và bộ chuyển vai trò (`Admin / Manager / Viewer`) ở góc dưới thanh bên trái để kiểm thử giao diện & phân quyền ngay lập tức.

---

## 3. Hướng dẫn Deploy \$0/tháng lên `hoa-thanh-youtube-stats.vercel.app`

### Bước 1: Tạo Database & Auth trên Supabase (Free)
1. Tạo project mới trên [Supabase](https://supabase.com).
2. Vào **SQL Editor**, dán và chạy toàn bộ nội dung file `supabase/schema.sql` (hoặc chạy `npx drizzle-kit push` từ máy).
3. Lấy `DATABASE_URL` (Transaction Pooler port `6543`), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.

### Bước 2: Tạo Google Cloud API & OAuth (Free, < 100 Gmail Testing)
1. Vào [Google Cloud Console](https://console.cloud.google.com) → tạo Project mới.
2. Bật **YouTube Data API v3** và **YouTube Analytics API**.
3. Tạo **API Key** (`YOUTUBE_API_KEY`) để lấy thông tin kênh & 50 video công khai từ link.
4. Cấu hình **OAuth consent screen**:
   - Chọn **External**, giữ trạng thái **Testing**.
   - Thêm danh sách các Gmail sở hữu/quản lý kênh vào mục **Test users** (tối đa 100 email).
   - Scopes: `userinfo.email`, `youtube.readonly`, `yt-analytics.readonly`, `yt-analytics-monetary.readonly`.
5. Tạo **OAuth 2.0 Client ID** (Web application):
   - Authorised redirect URIs:
     - `http://localhost:3000/api/oauth/google/callback`
     - `https://hoa-thanh-youtube-stats.vercel.app/api/oauth/google/callback`

### Bước 3: Deploy lên Vercel (Free Hobby)
1. Push source lên GitHub và import vào Vercel với tên project `hoa-thanh-youtube-stats` (sẽ nhận subdomain `hoa-thanh-youtube-stats.vercel.app`).
2. Khai báo toàn bộ biến môi trường theo `.env.example` (chú ý đặt `NEXT_PUBLIC_APP_URL=https://hoa-thanh-youtube-stats.vercel.app` và tạo chuỗi hex 64 ký tự cho `ENCRYPTION_KEY`).

### Bước 4: Bật Cron tự động (Free)
1. Trong GitHub Repo → **Settings → Secrets and variables → Actions**, thêm:
   - `APP_URL`: `https://hoa-thanh-youtube-stats.vercel.app`
   - `CRON_SECRET`: khớp với biến `CRON_SECRET` trên Vercel.
2. Workflow `.github/workflows/cron-sync.yml` sẽ tự động chạy mỗi 30 phút để đồng bộ xoay vòng các kênh và giữ Supabase không bị sleep.


## Cập nhật logic số liệu (migration 003)

Với Database đang chạy, áp dụng `supabase/migration_003.sql` **trước khi triển khai code này**. File chỉ thêm bảng/cột và cho phép giá trị NULL ở các chỉ số chưa có dữ liệu; chạy lại an toàn. Không chạy lại migration 002 để thực hiện bước này.

- Thêm link kênh sẽ lưu tổng view/sub/video công khai, mốc đo ban đầu và tự tải tối đa 50 video. Không cần OAuth để xem số liệu công khai. Nếu tải video lỗi, kênh vẫn được lưu và giao diện báo cần đồng bộ lại.
- Mốc công khai đầu/cuối ngày nằm trong `channel_public_snapshots`. Ngày dùng múi giờ YouTube Pacific. Chênh lệch bộ đếm là ước tính; không đại diện cho lượt xem realtime hoặc báo cáo Analytics chính xác. Ngày đầu có thể thiếu giờ, số sub công khai bị làm tròn.
- Không gán chênh lệch qua khoảng trống lớn hơn 36 giờ vào một ngày. Không có mốc hợp lệ thì để trống; không dựng lại lịch sử 28 ngày từ một bộ đếm tổng.
- Báo cáo dùng nguồn `public_snapshot_v2`, `analytics_api_basic`, `analytics_api_v2`. Những bản ghi cũ vẫn được giữ trong Database nhưng không đưa vào báo cáo vì có thể bị ghi đè hoặc thuộc sai kênh. Lần đồng bộ Analytics đầu sau cập nhật sẽ tải lại tối thiểu 365 ngày cho đúng Channel ID. Kênh công khai bắt đầu tích lũy lịch sử từ mốc đo mới.
- Giờ xem và doanh thu chưa lấy được dùng NULL/“—”. Doanh thu bằng 0 chỉ hiển thị khi YouTube thực sự trả về 0. Mất kết nối không xóa số liệu hợp lệ đã lưu. Quyền xem doanh thu vẫn áp dụng ở API.
- Tổng hợp chỉ cộng các ngày/kênh đã có dữ liệu; hiển thị phạm vi bao phủ. RPM dùng số view của đúng các ngày có doanh thu. USD quy đổi VND theo cùng tỷ giá hiện tại ở chi tiết và tổng quan.
- Cron chọn xoay vòng **mọi kênh**, gồm kho chờ làm; workflow GitHub phải được bật và cấu hình secret thì mới tự chạy. Lịch 30 phút/batch 20 là tần suất chạy job, không cam kết mỗi kênh được cập nhật sau 30 phút.

Kiểm tra tại máy (Node.js có hỗ trợ strip TypeScript, ví dụ Node 22.18+):

```bash
npm test
npm run lint
npm run build
```
