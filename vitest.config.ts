// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-01 10:05 PM Johnny Chu - Chu Hoàng Anh] P1-2 — test chạy tuần tự trên một CSDL test thật (kiot_test), không song song để migration không giẫm nhau.
// [2026-12-27 04:49 PM Johnny Chu - Chu Hoàng Anh] KHOA-CSDL — đè DATABASE_URL trước khi tệp test nào được nạp; tên CSDL sai thì cả bộ test không chạy.
// [2026-12-27 06:37 PM Johnny Chu - Chu Hoàng Anh] P5-KG — KIOT_BAN_CA_NGAY: cửa hàng chưa đặt khung giờ thì bán cả ngày, để bộ test không phụ thuộc giờ chạy.
import { defineConfig } from 'vitest/config';
import { lockDb } from './tests/csdl-test';

export default defineConfig({
  test: {
    include: ['apps/**/test/**/*.test.ts', 'packages/**/test/**/*.test.ts'],
    env: { DATABASE_URL: lockDb(), KIOT_BAN_CA_NGAY: '1' },
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
