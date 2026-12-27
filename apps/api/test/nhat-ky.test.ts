// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 07:04 PM Johnny Chu - Chu Hoàng Anh] P5-NK — nhật ký hoạt động đọc từ bằng chứng thao tác thật trên PostgreSQL.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openShops, q, type Shop } from './gia-lap/cua-hang.js';

type Row = Record<string, any>;
const PATH = '/api/v1/kiot/nhat-ky';
let env: Awaited<ReturnType<typeof openShops>>, A: Shop, B: Shop;
const report = async (quay: string, extra = '', key = A.key) => { const r = await env.req('GET', `${PATH}?quay=${quay}${extra}`, key); expect(r.statusCode, r.body).toBe(200); return r.json().data as Row; };
const track = (body: object, key = A.key) => env.req('POST', PATH, key, body);
const n = (r: Row, action: string) => (r.log.counts as Row[]).find((c) => c.action === action)?.count ?? 0;

beforeAll(async () => {
  const base = 1_620_000 + (Date.now() % 9000) * 2;
  env = await openShops('kiotnk', [base, base + 1], 'CN01'); [A, B] = env.shops as [Shop, Shop];
});
afterAll(() => env?.server.close());

describe('P5-NK nhật ký hoạt động', () => {
  it('đơn bán, phiếu trả, đơn hỏng: có sẵn trong nhật ký, đúng số phiếu và quầy; đơn hỏng là một thao tác chứ không phải một đơn', async () => {
    const s = await A.sell('2'); await A.giveBack(s.no, '1');
    expect((await A.sell('1', { payments: [{ method: 'TM', amount: '1' }] })).status).toBe(400);
    const r = await report(A.quay);
    expect([r.summary.orders, n(r, 'kiot.sale.confirm'), n(r, 'kiot.return.create'), r.goal.today, r.goal.yesterday]).toEqual([1, 2, 1, 1, 0]);
    const sales = (r.log.rows as Row[]).filter((x) => x.action === 'kiot.sale.confirm');
    expect(sales.map((x) => [x.label, x.detail])).toEqual([['Tạo đơn hàng', expect.stringMatching(/Không thành công \(\w+\)/)], ['Tạo đơn hàng', `${s.no} · Quầy ${A.quay} · 1 dòng hàng`]]);
    expect(r.log.rows.find((x: Row) => x.action === 'kiot.return.create')).toMatchObject({ label: 'Lập phiếu trả hàng, hoàn tiền', detail: expect.stringContaining('Khách đổi ý') });
    expect(Date.parse(r.summary.last_order_at)).toBeGreaterThan(Date.now() - 600_000);
  });
  it('việc chỉ xem do máy bán gửi theo lô: đúng giờ, đúng loại máy; thao tác ghi cùng người lấy theo loại máy đó', async () => {
    const s = await A.sell();
    const r0 = await report(A.quay);
    const sent = await track({ quay: A.quay, device: 'tablet', events: [{ type: 'customer_search', ago: 20 }, { type: 'order_reopen', ago: 10, ref: s.ref }, { type: 'order_print', ago: 0, ref: s.ref }] });
    expect([sent.statusCode, sent.json().data]).toEqual([200, { saved: 3 }]);
    const r = await report(A.quay);
    expect(r.summary.events - r0.summary.events).toBe(3); // lần gửi lô không tự tính thành một thao tác
    const seen = (r.log.rows as Row[]).filter((x) => ['order_print', 'order_reopen', 'customer_search'].includes(x.action));
    expect(seen.map((x: Row) => [x.label, x.device, x.detail])).toEqual([['In hóa đơn', 'Máy tính bảng', `${s.no} · Quầy ${A.quay}`], ['Mở lại đơn cũ', 'Máy tính bảng', `${s.no} · Quầy ${A.quay}`], ['Tìm kiếm khách hàng', 'Máy tính bảng', `Quầy ${A.quay}`]]);
    expect(Date.parse(seen[0]!.at) - Date.parse(seen[2]!.at)).toBe(20_000);
    expect(r.log.rows.find((x: Row) => x.action === 'kiot.sale.confirm').device).toBe('Máy tính bảng');
  });
  it('lọc theo loại thao tác: bảng chỉ còn loại đó, số liệu của chi nhánh giữ nguyên', async () => {
    const all = await report(A.quay), one = await report(A.quay, '&act=order_print');
    expect([one.log.total, one.log.rows.every((x: Row) => x.action === 'order_print'), one.summary, one.log.counts]).toEqual([n(all, 'order_print'), true, all.summary, all.log.counts]);
  });
  it('khoảng ngày: ngày trống vẫn có dòng, ngày mới trước; quá 31 ngày thì giữ 31 ngày gần nhất; ngày ngược thì báo', async () => {
    const to = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10), r = await report(A.quay, `&from=2026-01-01&to=${to}`);
    expect([r.summary.by_day.length, r.to, r.summary.by_day[0].date, r.from]).toEqual([31, to, to, r.summary.by_day[30].date]);
    expect(r.summary.by_day[5]).toMatchObject({ events: 0, first_at: '', minutes: 0 });
    const old = await report(A.quay, '&from=2026-01-01&to=2026-01-03');
    expect([old.summary.events, old.summary.by_day.length, old.band, old.goal.today]).toEqual([0, 3, 'none', r.goal.today]);
    expect((await env.req('GET', `${PATH}?quay=${A.quay}&from=2026-02-02&to=2026-02-01`, A.key)).json().error.details.code).toBe('DATE_RANGE');
  });
  it('nhiều chi nhánh: mỗi chi nhánh số riêng, bảng chung có cả hai và đánh dấu chi nhánh mình; cửa hàng khác không thấy', async () => {
    await q(`INSERT INTO kiot_quay (tenant_id, code, name, kho, chi_nhanh, created_by) SELECT tenant_id, 'NKHAI', 'Quầy hai', kho, 'CN02', 'test' FROM kiot_quay WHERE tenant_id = $1 AND code = $2`, [A.tenant, A.quay]);
    const one = await report(A.quay);
    await track({ quay: 'NKHAI', device: 'pc', events: [{ type: 'app_open', ago: 0 }] }, A.cashier);
    const two = await report('NKHAI');
    expect([two.summary.events, two.summary.orders]).toEqual([1, 0]);
    expect(two.board.map((x: Row) => [x.branch, x.mine, Object.keys(x).includes('orders')])).toEqual([['CN01', false, false], ['CN02', true, false]]);
    expect((await report(A.quay)).summary.orders).toBe(one.summary.orders);
    const b = await report(B.quay, '', B.key);
    expect([b.board.length, b.summary.orders, n(b, 'order_print')]).toEqual([1, 0, 0]);
  });
  it('lô sai khuôn bị từ chối', async () => {
    for (const events of [[], [{ type: 'la', ago: 0 }], [{ type: 'app_open', ago: -1 }], Array.from({ length: 51 }, () => ({ type: 'app_open', ago: 0 }))]) expect((await track({ device: 'pc', events })).statusCode).toBe(400);
  });
});
