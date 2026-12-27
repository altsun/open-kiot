// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:49 PM Johnny Chu - Chu Hoàng Anh] KHOA-CSDL — một chỗ duy nhất chọn CSDL cho test và E2E.
//   Lõi có mặc định DATABASE_URL = localhost:5434/ketoan: test nạp mã nguồn trước khi khung đặt biến thì nối thẳng vào sổ Kế toán của máy đang chạy.
//   Vì vậy cấu hình Vitest / Playwright luôn đè DATABASE_URL: có TEST_DATABASE_URL thì dùng nó, không thì địa chỉ không nối được. Không có cổng mặc định nào.

/** Cổng 1 trên máy này: không ai nghe, nối là hỏng ngay. */
export const DEAD_DB = 'postgres://khong:khong@127.0.0.1:1/khong_duoc_dung';
type Env = Record<string, string | undefined>;

/** Địa chỉ CSDL test. Thiếu biến hoặc tên không phải kiot_test* ⇒ dừng. Lời báo không kèm địa chỉ vì trong đó có mật khẩu. */
export function testDbUrl(env: Env = process.env): string {
  const raw = env.TEST_DATABASE_URL;
  if (!raw) throw new Error('Thiếu TEST_DATABASE_URL. Test không có CSDL mặc định; ví dụ: TEST_DATABASE_URL=postgres://<user>:<mật khẩu>@127.0.0.1:<cổng>/kiot_test');
  let name: string;
  try { name = new URL(raw).pathname.slice(1); } catch { throw new Error('TEST_DATABASE_URL không phải địa chỉ hợp lệ'); }
  if (!/^kiot_test(_[a-z0-9_]+)?$/.test(name)) throw new Error(`Từ chối chạy test trên CSDL "${name}": tên phải là kiot_test hoặc kiot_test_*`);
  return raw;
}

/** Đè DATABASE_URL của tiến trình, kể cả khi môi trường đã có sẵn giá trị khác. Trả về giá trị đã đặt. */
export function lockDb(env: Env = process.env): string {
  return env.DATABASE_URL = env.TEST_DATABASE_URL ? testDbUrl(env) : DEAD_DB;
}
