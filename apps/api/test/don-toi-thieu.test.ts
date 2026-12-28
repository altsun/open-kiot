// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 06:53 PM Johnny Chu - Chu Hoàng Anh] P5-TT — đơn dưới tổng tối thiểu thì không ra; số và cách tính theo open-pos@104b3075:functions/class-tgs-pos-order-handler.php:283-298.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openShops, q, type Shop } from './gia-lap/cua-hang.js';

const PATH = '/api/v1/kiot/cai-dat/don-toi-thieu';
let env: Awaited<ReturnType<typeof openShops>>, A: Shop, B: Shop;
const put = (min_total: unknown, key = A.key) => env.req('PUT', PATH, key, { min_total });
const get = async (s: Shop) => (await env.req('GET', PATH, s.key)).json().data.min_total as number;
const count = async () => (await q<{ n: number }>('SELECT count(*)::int AS n FROM kiot_sale WHERE tenant_id = $1', [A.tenant]))[0]!.n;
const stock = () => q('SELECT * FROM kiot_stock_balance WHERE tenant_id = $1 ORDER BY 1, 2, 3', [A.tenant]);
/** Một món 108.000 giảm tay còn đúng `total` đồng. */
const forTotal = (total: number, key?: string) => env.server.app.inject({ method: 'POST', url: '/api/v1/kiot/ban-hang', headers: { 'x-api-key': A.key, 'idempotency-key': key ?? `tt-${A.tenant}-${total}-${Math.random()}` },
  payload: { quay: A.quay, lines: [{ line_key: '1', item_id: A.item, qty: '1', ...(total < 108000 ? { discount_gross: String(108000 - total), manual_reason: 'hàng móp' } : {}) }], payments: total ? [{ method: 'TM', amount: String(total) }] : [] } });

beforeAll(async () => {
  const base = 1_600_000 + (Date.now() % 9000) * 2;
  env = await openShops('kiottt', [base, base + 1]); [A, B] = env.shops as [Shop, Shop];
});
beforeEach(async () => { expect((await put(1000)).statusCode).toBe(200); });
afterAll(() => env?.server.close());

describe('P5-TT tổng đơn tối thiểu', () => {
  it('mặc định 1.000đ: 999đ bị chặn, đúng 1.000đ thì bán được; bị chặn thì không có đơn, không trừ tồn', async () => {
    expect(await get(B)).toBe(1000);
    const n = await count(), truoc = await stock(), r = await forTotal(999);
    expect([r.statusCode, r.json().error.details]).toEqual([400, { code: 'BELOW_MIN_TOTAL', min: '1000', total: '999' }]);
    expect(r.json().error.message).toContain('từ 1.000đ trở lên');
    expect([await count(), await stock()]).toEqual([n, truoc]);
    const ok = await forTotal(1000); expect(ok.statusCode, ok.body).toBe(201);
  });
  it('đơn chỉ có hàng tặng bị chặn và báo thêm món có tiền; thêm một món có tiền thì bán được', async () => {
    const gift = { line_key: '2', item_id: A.item, qty: '1', is_gift: true, manual_reason: 'Khách quen' };
    const no = await env.req('POST', '/api/v1/kiot/ban-hang', A.key, { quay: A.quay, lines: [gift], payments: [] });
    expect([no.statusCode, no.json().error.details.code]).toEqual([400, 'BELOW_MIN_TOTAL']);
    expect(no.json().error.message).toContain('thêm ít nhất một món có tiền');
    expect((await A.sell('1', { lines: [{ line_key: '1', item_id: A.item, qty: '1' }, gift] })).status).toBe(201);
  });
  it('đổi hàng ngang giá: khách không trả thêm đồng nào vẫn ra đơn, vì xét tổng đơn mới chứ không xét phần chênh', async () => {
    const s = await A.sell();
    const r = await env.req('POST', '/api/v1/kiot/doi-hang', A.key, { quay: A.quay, return: { sale_no: s.no, reason: 'Khách đổi ý', lines: [{ line_key: '1', qty: '1' }] }, order: { lines: [{ line_key: '1', item_id: A.item, qty: '1' }], payments: [] } });
    expect(r.statusCode, r.body).toBe(201);
  });
  it('gửi lại khoá của đơn đã ghi trước khi nâng mức thì vẫn trả đơn cũ', async () => {
    const key = `tt-lai-${A.tenant}`, first = (await forTotal(5000, key)).json().data;
    await put(10_000);
    const again = await forTotal(5000, key);
    expect([again.statusCode < 300, again.json().data.sale_no]).toEqual([true, first.sale_no]);
    expect((await forTotal(5000)).statusCode).toBe(400);
  });
  it('chi nhánh đặt mức riêng: quầy của chi nhánh đó theo mức riêng, bỏ đi thì theo mức chung; thu ngân đọc được mức ở quầy của mình mà không sửa được; chi nhánh lạ và cửa hàng khác không đổi', async () => {
    const CN = `${PATH}/chi-nhanh`, nhanh = (await q<{ c: string }>('SELECT chi_nhanh AS c FROM kiot_quay WHERE tenant_id = $1 AND code = $2', [A.tenant, A.quay]))[0]!.c;
    const dat = (min_total: unknown, key = A.key, branch = nhanh) => env.req('PUT', CN, key, { branch, min_total });
    const o = async (s: Shop, key = s.key) => (await env.req('GET', `/api/v1/kiot/ban-hang/don-toi-thieu?quay=${s.quay}`, key)).json().data?.min_total;
    expect(await o(A)).toBe(1000);
    expect((await dat(50_000)).json().data).toEqual({ branch: nhanh, min_total: 50_000 });
    expect((await env.req('GET', CN, A.key)).json().data.items).toContainEqual({ branch: nhanh, min_total: 50_000 });
    expect([await o(A), await o(B), (await forTotal(49_999)).statusCode, (await forTotal(50_000)).statusCode]).toEqual([50_000, 1000, 400, 201]);
    expect([(await dat(1, A.cashier)).statusCode, (await dat(1, A.key, 'CN-LA')).statusCode, (await dat(-1)).statusCode, (await dat(1_000_001)).statusCode]).toEqual([403, 404, 400, 400]);
    await dat(0); expect([await o(A), (await forTotal(999)).statusCode]).toEqual([0, 201]); // 0 là tắt riêng chi nhánh này
    expect((await dat(null)).json().data).toEqual({ branch: nhanh, min_total: null });
    expect([await o(A), (await forTotal(999)).statusCode]).toEqual([1000, 400]);
  });
  it('0 là tắt; mức sai và người không có quyền bị từ chối; cửa hàng khác không đổi', async () => {
    expect((await put(0)).json().data).toEqual({ min_total: 0 });
    const zero = await forTotal(0); expect(zero.statusCode, zero.body).toBe(201);
    for (const bad of [-1, 1.5, 1_000_001, 'x']) expect((await put(bad)).statusCode).toBe(400);
    expect((await put(5000, A.cashier)).statusCode).toBe(403);
    expect([await get(A), await get(B)]).toEqual([0, 1000]);
  });
});
