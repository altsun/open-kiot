// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:52 AM Johnny Chu - Chu Hoàng Anh] P4-2 — tích hợp với Open Kế toán THẬT, chạy riêng (không nằm trong bộ test thường vì cần một bản Kế toán đang chạy):
//   KETOAN_THAT_URL=http://127.0.0.1:<cổng> KETOAN_THAT_KEY=<khoá> npx vitest run --config apps/api/tich-hop/vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['apps/api/tich-hop/**/*.test.ts'], fileParallelism: false, testTimeout: 120_000, hookTimeout: 180_000 } });
