// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 06:50 PM Johnny Chu - Chu Hoàng Anh] P5-KHL — ngày bán theo giờ Việt Nam và số phiếu trả của đơn có bill Z, qua API trên PostgreSQL thật.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { openShops, q, type Shop } from './gia-lap/cua-hang.js';

let env: Awaited<ReturnType<typeof openShops>>, A: Shop;
beforeAll(async () => { env = await openShops('kiotkhl', [1_580_000 + (Date.now() % 9000) * 2], 'CN01'); A = env.shops[0]!; });
afterEach(() => { vi.useRealTimers(); });
afterAll(() => env?.server.close());

describe('P5-KHL', () => {
  it('ngày bán theo giờ Việt Nam, không theo UTC: 23:30 vẫn là hôm đó, 00:30 đã sang ngày mới', async () => {
    const dayAt = async (vn: string) => {
      vi.useFakeTimers({ toFake: ['Date'], now: new Date(vn) });
      const s = await A.sell(); expect(s.status).toBe(201);
      vi.useRealTimers();
      return (await q<{ d: string }>(`SELECT to_char(business_date, 'YYYY-MM-DD') AS d FROM kiot_sale WHERE tenant_id = $1 AND doc_ref = $2`, [A.tenant, s.ref]))[0]!.d;
    };
    expect(await dayAt('2026-12-20T23:30:00+07:00')).toBe('2026-12-20');
    expect(await dayAt('2026-12-21T00:30:00+07:00')).toBe('2026-12-21'); // UTC lúc này còn là ngày 20
  });
  it('phiếu trả của đơn có bill Z chung một dãy số với phiếu trả thường, không có đuôi Z', async () => {
    expect((await env.req('PUT', '/api/v1/kiot/cai-dat/ma-phieu', A.key, { branch: 'CN01', style: 'bt', shop_code: '26001' })).statusCode).toBe(200);
    const no = async (ref: string) => (await q<{ return_no: string }>('SELECT return_no FROM kiot_return WHERE tenant_id = $1 AND doc_ref = $2', [A.tenant, ref]))[0]!.return_no;
    const first = await no(await A.giveBack((await A.sell()).no, '1'));
    const s = await A.sell('1', { lines: [{ line_key: '1', item_id: A.item, qty: '1' }, { line_key: '2', item_id: A.item, qty: '1', is_gift: true, manual_reason: 'Khách quen' }] });
    const z = await env.req('POST', `/api/v1/kiot/ban-hang/${s.ref}/dong/2/bill-z`, A.key, {});
    expect(z.statusCode, z.body).toBeLessThan(300);
    const back = await env.req('POST', '/api/v1/kiot/tra-hang', A.key, { quay: A.quay, refund_method: 'TM', reason: 'Khách đổi ý', sale_no: s.no, lines: [{ line_key: '1', qty: '1' }, { line_key: '2', qty: '1' }] });
    expect(back.statusCode, back.body).toBe(201);
    const last = await no(await A.giveBack((await A.sell()).no, '1'));
    expect([first, back.json().data.return_no, last]).toEqual(['26001.B00001', '26001.B00002', '26001.B00003']);
  });
});
