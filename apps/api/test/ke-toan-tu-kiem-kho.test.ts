// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:17 PM Johnny Chu - Chu Hoàng Anh] P4-3KV — tự kiểm danh mục: mã kho, chi nhánh, ngân hàng, lý do. HTTP và PostgreSQL thật, đầu Kế toán GIẢ.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { openShops, q, type Shop } from './gia-lap/cua-hang.js';

const P = '/api/v1/kiot/ke-toan';
let env: Awaited<ReturnType<typeof openShops>>, fake: FakeKetoan, B: Shop;
const call = async (method: 'POST' | 'PUT', path: string, body: object) => { const r = await env.req(method, P + path, B.key, body); return { status: r.statusCode, data: r.json().data }; };

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiotkho', [1_850_000 + (Date.now() % 9000)]);
  B = env.shops[0]!;
  fake = await new FakeKetoan().start();
  expect((await call('PUT', '/ket-noi', { base_url: fake.url, remote_tenant: 'gia', api_key: `kt_${randomBytes(16).toString('hex')}` })).status).toBe(200);
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); });

describe('tự kiểm danh mục với Kế toán', () => {
  it('tự kiểm mã kho: Kế toán không có, ngừng dùng, khác chi nhánh, quầy chưa khai kho, kho tổng còn tồn ⇒ hỏng và nêu tên; khoá thiếu quyền đọc danh mục thì nói rõ', async () => {
    const line = async (code: string) => (await call('POST', '/tu-kiem', {})).data.checks.find((c: { code: string }) => c.code === code) as { level: string; message: string };
    const kho = (await q<{ kho: string }>('SELECT kho FROM kiot_quay WHERE tenant_id = $1', [B.tenant]))[0]!.kho, good = { code: kho, branchCode: '00000', isActive: true };
    const put = (...w: object[]) => { fake.lists['/api/v1/warehouses'] = w as Record<string, unknown>[]; };
    put(good);
    expect(await line('WAREHOUSE')).toEqual({ code: 'WAREHOUSE', level: 'ok', message: '1 kho trùng mã và chi nhánh với Kế toán' });
    for (const [w, say] of [[{ ...good, code: kho.toLowerCase() }, `không có kho ${kho} (quầy ${B.quay})`], [{ ...good, isActive: false }, 'đã ngừng dùng'], [{ ...good, branchCode: 'CN7' }, 'thuộc chi nhánh 00000, ở Kế toán thuộc CN7']] as const) {
      put(w);
      expect(await line('WAREHOUSE')).toMatchObject({ level: 'fail', message: expect.stringContaining(say) });
    }
    put(good);
    await q(`INSERT INTO kiot_stock_balance (tenant_id, kho, item_id, qty_base) VALUES ($1, 'TONG', $2, 5), ($1, 'HETTON', $2, 0)`, [B.tenant, B.item]);
    expect(await line('WAREHOUSE')).toMatchObject({ level: 'fail', message: 'Kế toán không có kho TONG' });
    put(good, { code: 'TONG', branchCode: 'CN0', isActive: true });
    expect(await line('WAREHOUSE')).toMatchObject({ level: 'ok' });
    await q("UPDATE kiot_quay SET kho = '' WHERE tenant_id = $1", [B.tenant]);
    expect(await line('WAREHOUSE')).toMatchObject({ level: 'fail', message: expect.stringContaining(`Quầy ${B.quay} chưa khai kho`) });
    await q('UPDATE kiot_quay SET kho = $2 WHERE tenant_id = $1', [B.tenant, kho]);
    fake.lists['/api/v1/branches'] = [{ code: 'CN1', name: 'Một' }, { code: 'cn 2', name: 'Mã có khoảng trắng' }];
    expect(await line('CASH_CATALOG')).toMatchObject({ level: 'warn', message: expect.stringContaining('chi nhánh "cn 2"') });
    fake.denied = '/api/v1/warehouses';
    expect(await line('WAREHOUSE')).toMatchObject({ level: 'fail', message: expect.stringContaining('catalog:read') });
  });

  it('khoá không đọc được phiếu bán do kế toán lập ⇒ cảnh báo nêu đúng quyền thiếu, không chặn gửi; có quyền thì đạt', async () => { // [2026-12-28 09:00 AM Johnny Chu - Chu Hoàng Anh] L2-QUYEN-PB
    const run = async () => (await call('POST', '/tu-kiem', {})).data as { ok: boolean; checks: { code: string; level: string; message: string }[] }, line = (r: Awaited<ReturnType<typeof run>>) => r.checks.find((c) => c.code === 'READ_SALES');
    fake.denied = '';
    expect(line(await run())).toMatchObject({ level: 'ok' });
    fake.denied = '/api/v1/m/phieu-ban/docs';
    const r = await run();
    expect(line(r)).toEqual({ code: 'READ_SALES', level: 'warn', message: 'Màn Đơn hàng không hiện được phiếu bán do kế toán lập: khoá thiếu quyền phieu-ban:read (HTTP_403)' });
    expect(r.ok).toBe(!r.checks.some((c) => c.level === 'fail'));
  });
});
