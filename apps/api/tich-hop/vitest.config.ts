// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:52 AM Johnny Chu - Chu Hoàng Anh] P4-2 — tích hợp với Open Kế toán THẬT, chạy riêng (không nằm trong bộ test thường vì cần một bản Kế toán đang chạy):
//   KETOAN_THAT_URL=http://127.0.0.1:<cổng> KETOAN_THAT_KEY=<khoá> npx vitest run --config apps/api/tich-hop/vitest.config.ts
// [2026-12-27 03:27 PM Johnny Chu - Chu Hoàng Anh] TICH-HOP-4 — đuôi .it.ts, không phải .test.ts: bizcity-test nhận mọi .test.ts dưới apps/ và từ chối chạy trọn bộ khi có tệp Vitest thường không nhận.
// [2026-12-27 04:49 PM Johnny Chu - Chu Hoàng Anh] KHOA-CSDL — đè DATABASE_URL như bộ test thường.
import { defineConfig } from 'vitest/config';
import { lockDb } from '../../../tests/csdl-test';

export default defineConfig({ test: { env: { DATABASE_URL: lockDb() }, include: ['apps/api/tich-hop/**/*.it.ts'], fileParallelism: false, testTimeout: 120_000, hookTimeout: 180_000 } });
