// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:20 AM Johnny Chu - Chu Hoàng Anh] P3-2 — E2E màn bán trên API + PostgreSQL thật. Chạy: TEST_DATABASE_URL=postgres://…/kiot_test pnpm e2e:web
//   Hai tiến trình (API, bản web đã build) do Playwright mở và tự tắt khi xong; cổng khác bản dev nên chạy cạnh nhau được.
// [2026-12-27 04:49 PM Johnny Chu - Chu Hoàng Anh] KHOA-CSDL — thiếu TEST_DATABASE_URL thì dừng ngay ở đây, trước khi mở máy chủ.
import { defineConfig } from '@playwright/test';
import { lockDb, testDbUrl } from '../../../tests/csdl-test';

testDbUrl();
const DATABASE_URL = lockDb();
const API = Number(process.env.KIOT_E2E_API_PORT ?? 8161), WEB = Number(process.env.KIOT_E2E_WEB_PORT ?? 5191);
export default defineConfig({
  testDir: '.', testMatch: '*.e2e.ts', outputDir: '../../../output/e2e', reporter: 'list',
  workers: 1, retries: 0, timeout: 45_000, expect: { timeout: 8_000 },
  use: { baseURL: `http://127.0.0.1:${WEB}`, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: 1366, height: 768 }, trace: 'retain-on-failure' },
  webServer: [
    { command: 'npx tsx apps/web/e2e/may-chu.ts', cwd: '../../..', url: `http://127.0.0.1:${API}/api/v1/system/core-routes`, timeout: 180_000, reuseExistingServer: false, stdout: 'ignore', stderr: 'pipe', env: { PORT: String(API), DATABASE_URL, KIOT_BAN_CA_NGAY: '1' } },
    { command: `npx vite build --outDir ../../output/e2e-web --emptyOutDir && npx vite preview --outDir ../../output/e2e-web --host 127.0.0.1 --port ${WEB} --strictPort`, cwd: '..', stdout: 'ignore', stderr: 'pipe', url: `http://127.0.0.1:${WEB}`, timeout: 60_000, reuseExistingServer: false, env: { KIOT_WEB_PORT: String(WEB), KIOT_API_ORIGIN: `http://127.0.0.1:${API}`, VITE_KIOT_TENANT: 'e2e', VITE_KIOT_DEV_KEY: '' } },
  ],
});
