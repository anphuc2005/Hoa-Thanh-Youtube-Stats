-- Migration 002: Tinh gọn bảng/cột và bổ sung thông tin tài khoản kênh (Email, Mật khẩu, Email khôi phục, 2FA)
-- Chạy 1 lần trong Supabase Dashboard -> SQL Editor (an toàn khi chạy lại nhờ IF EXISTS / IF NOT EXISTS)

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
