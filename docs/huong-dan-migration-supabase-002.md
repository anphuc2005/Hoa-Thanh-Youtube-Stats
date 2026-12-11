# Hướng dẫn cập nhật Database trên Supabase (Migration 002)

Tài liệu này hướng dẫn bạn cập nhật cấu trúc bảng trên **Supabase** sau đợt chỉnh sửa chức năng (bỏ 4 tab phụ, bỏ 5 trường cũ và thêm 4 trường tài khoản: `Email`, `Mật khẩu`, `Email khôi phục`, `2FA`).

> **Quan trọng:** Hãy chạy bước cập nhật SQL trên Supabase **trước** (hoặc ngay sau) khi bạn push code mới lên GitHub để Vercel deploy.

---

## Bước 1: Mở SQL Editor trên Supabase

1. Đăng nhập vào [Supabase Dashboard](https://supabase.com/dashboard).
2. Chọn project của website **Hoa Thanh YouTube Stats**.
3. Ở thanh menu bên trái, bấm chọn **SQL Editor** (biểu tượng `>_`).
4. Bấm nút **+ New query** để mở một tab SQL trống.

---

## Bước 2: Chạy lệnh Migration 002

Copy toàn bộ đoạn SQL bên dưới (cũng được lưu tại file `supabase/migration_002.sql`) và dán vào ô SQL Editor, sau đó bấm nút **Run** (hoặc `Cmd + Enter`):

```sql
BEGIN;

-- 1. Thêm 4 cột thông tin tài khoản vào bảng channels
ALTER TABLE channels
  ADD COLUMN IF NOT EXISTS account_email text,
  ADD COLUMN IF NOT EXISTS encrypted_account_password text,
  ADD COLUMN IF NOT EXISTS recovery_email text,
  ADD COLUMN IF NOT EXISTS encrypted_two_factor_secret text;

-- 2. Xóa 5 cột không còn sử dụng trên bảng channels
ALTER TABLE channels
  DROP COLUMN IF EXISTS ownership_type,
  DROP COLUMN IF EXISTS partner_name,
  DROP COLUMN IF EXISTS drive_url,
  DROP COLUMN IF EXISTS canva_url,
  DROP COLUMN IF EXISTS manager_role;

-- 3. Xóa 4 bảng chức năng phụ không còn sử dụng
DROP TABLE IF EXISTS channel_tasks CASCADE;
DROP TABLE IF EXISTS channel_resources CASCADE;
DROP TABLE IF EXISTS channel_comments CASCADE;
DROP TABLE IF EXISTS channel_live_setups CASCADE;

COMMIT;
```

Kết quả thành công sẽ hiện thông báo: **`Success. No rows returned`**.

---

## Bước 3: Kiểm tra lại kết quả trên Supabase

1. Chạy nhanh câu truy vấn kiểm tra sau trong SQL Editor:

```sql
SELECT column_name
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'channels'
ORDER BY ordinal_position;
```

- **Phải thấy** 4 cột mới: `account_email`, `encrypted_account_password`, `recovery_email`, `encrypted_two_factor_secret`.
- **Không còn thấy** 5 cột cũ: `ownership_type`, `partner_name`, `drive_url`, `canva_url`, `manager_role`.
- Cột `cms_network` vẫn được giữ nguyên dưới DB (trên giao diện hiển thị là **`GA - CMS`**).

2. Vào mục **Table Editor** bên menu trái để kiểm tra: 4 bảng `channel_tasks`, `channel_resources`, `channel_comments`, `channel_live_setups` đã biến mất, chỉ còn lại 10 bảng cốt lõi:
   - `users`, `markets`, `channels`, `channel_google_connections`, `channel_daily_metrics`, `channel_videos`, `channel_audit_logs`, `exchange_rates`, `app_settings`, `sync_logs`.

---

## Bước 4: Đẩy code mới lên GitHub để Vercel tự Deploy

Sau khi chạy xong SQL ở Bước 2, chạy lệnh sau ở Terminal dự án:

```bash
git add -A
git commit -m "feat: GA-CMS, channel credentials with TOTP 2FA, remove unused tabs"
git push
```

> **Lưu ý bảo mật:** Mật khẩu (`encrypted_account_password`) và 2FA (`encrypted_two_factor_secret`) được mã hóa bằng biến `ENCRYPTION_KEY` trên Vercel. **Không được đổi `ENCRYPTION_KEY` trên Vercel sau khi đã lưu mật khẩu/2FA**, nếu đổi thì các mật khẩu cũ sẽ không giải mã được.
