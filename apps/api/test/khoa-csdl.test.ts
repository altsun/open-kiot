// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:49 PM Johnny Chu - Chu Hoàng Anh] KHOA-CSDL — tệp này CỐ Ý nạp cấu hình lõi bằng import tĩnh, trước mọi khung test: đúng thứ tự đã từng nối nhầm vào localhost:5434/ketoan.
//   Chỉ đọc giá trị cấu hình, không mở kết nối nào.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '@bizcity/platform/config/env';
import { DEAD_DB, lockDb, testDbUrl } from '../../../tests/csdl-test.js';

const LEDGER = 'postgres://ketoan:ketoan@localhost:5434/ketoan'; // mặc định của lõi: packages/platform/src/config/env.ts:48
const TEST = 'postgres://u:p@127.0.0.1:1/kiot_test_x';
const ROOT = path.resolve(__dirname, '../../..');

it('nạp mã nguồn trước khung: lõi thấy CSDL test, hoặc địa chỉ không nối được', () => {
  expect(env.DATABASE_URL).toBe(process.env.TEST_DATABASE_URL ?? DEAD_DB);
  expect(env.DATABASE_URL).not.toMatch(/5434|\/ketoan/);
});

describe('cấu hình đè DATABASE_URL đã có sẵn', () => {
  const saved = { DATABASE_URL: process.env.DATABASE_URL, TEST_DATABASE_URL: process.env.TEST_DATABASE_URL };
  const put = (k: keyof typeof saved, v: string | undefined) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; };
  beforeEach(() => { vi.resetModules(); put('DATABASE_URL', LEDGER); });
  afterEach(() => { put('DATABASE_URL', saved.DATABASE_URL); put('TEST_DATABASE_URL', saved.TEST_DATABASE_URL); });
  const configs = { thuong: () => import('../../../vitest.config.js'), 'tich-hop': () => import('../tich-hop/vitest.config.js') };

  for (const [name, load] of Object.entries(configs)) {
    it(`Vitest ${name}: có biến test thì dùng, không có thì địa chỉ chết, tên lạ thì dừng`, async () => {
      const dbOf = async () => ((await load()).default as { test: { env?: Record<string, string> } }).test.env?.DATABASE_URL;
      put('TEST_DATABASE_URL', undefined);
      expect(await dbOf()).toBe(DEAD_DB);
      vi.resetModules(); put('TEST_DATABASE_URL', TEST);
      expect(await dbOf()).toBe(TEST);
      vi.resetModules(); put('TEST_DATABASE_URL', LEDGER);
      await expect(dbOf()).rejects.toThrow(/Từ chối chạy test/);
    });
  }

  it('Playwright: thiếu biến thì dừng; có biến thì máy chủ E2E nhận CSDL test', async () => {
    const load = async () => (await import('../../web/e2e/playwright.config.js')).default as { webServer: { env: Record<string, string> }[] };
    put('TEST_DATABASE_URL', undefined);
    await expect(load()).rejects.toThrow(/Thiếu TEST_DATABASE_URL/);
    await expect(import('../../web/e2e/csdl.js')).rejects.toThrow(/Thiếu TEST_DATABASE_URL/);
    vi.resetModules(); put('TEST_DATABASE_URL', TEST);
    expect((await load()).webServer[0]!.env.DATABASE_URL).toBe(TEST);
    expect(process.env.DATABASE_URL).toBe(TEST);
    expect((await import('../../web/e2e/csdl.js')).E2E_URL).toBe('postgres://u:p@127.0.0.1:1/kiot_test_e2e');
  });
});

it('chỉ nhận tên kiot_test hoặc kiot_test_*; lời báo không lộ mật khẩu', () => {
  const at = (name: string) => ({ TEST_DATABASE_URL: `postgres://u:mat-khau@127.0.0.1:1/${name}`, DATABASE_URL: LEDGER });
  for (const ok of ['kiot_test', 'kiot_test_e2e', 'kiot_test_moi?sslmode=disable']) expect(lockDb(at(ok))).toBe(at(ok).TEST_DATABASE_URL);
  for (const bad of ['ketoan', 'kiot', 'ketoan_test', 'test', 'kiot_testing', 'x_kiot_test', '']) {
    expect(() => testDbUrl(at(bad)), bad).toThrow(/Từ chối chạy test/);
    try { testDbUrl(at(bad)); } catch (e) { expect(String(e)).not.toContain('mat-khau'); }
  }
});

it('không tệp test nào tự chọn CSDL mặc định', () => {
  const files = ['apps/api/test', 'apps/api/tich-hop', 'apps/web/test', 'apps/web/e2e', 'packages/retail-kernel/test'].flatMap((d) =>
    (readdirSync(path.join(ROOT, d), { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => path.join(ROOT, d, f)));
  expect(files.length).toBeGreaterThan(100);
  const bad = files.filter((f) => f !== __filename && /DATABASE_URL\s*(\?\?|\|\|)|127\.0\.0\.1:55\d{3}\//.test(readFileSync(f, 'utf8')));
  expect(bad.map((f) => path.basename(f))).toEqual([]);
});
