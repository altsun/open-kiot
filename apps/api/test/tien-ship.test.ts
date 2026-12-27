// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:50 AM Johnny Chu - Chu Hoàng Anh] L2-SHIP — tiền ship thu hộ qua API thật trên PostgreSQL: công tắc, tách khỏi đơn, xem lại, ca bán, huỷ đơn chờ, đổi hàng.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 2_010_000 + (Date.now() % 9000);
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, Q = '', AO = '';
const ban = (payments: Row[], o: Row = {}) => k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: AO, qty: '1' }], payments, ...o });
const loi = async (r: ReturnType<typeof ban>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code ?? 'được']; };
const ct = (on: boolean): Promise<Row> => k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { ship_collect: on, reason: 'thử tiền ship' }));
const soDon = async () => (await pgq('SELECT count(*)::int AS n FROM kiot_sale WHERE tenant_id = $1', [A]))[0]!.n;

beforeAll(async () => {
  k = await khung('kiotship', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan', them: ['kiot:ca-mo'] } });
  Q = `SH${k.RUN}`;
  await k.quay(A, Q, `KS${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AS${k.RUN}`, `KS${k.RUN}`, '100');
});
afterAll(() => k?.dong());

describe('L2-SHIP tiền ship thu hộ', () => {
  it('mặc định tắt: gửi tiền ship thì từ chối, không ghi đơn; quản lý bật thì nhận', async () => {
    const n = await soDon();
    expect(await loi(ban([{ method: 'TM', amount: '130000' }], { ship_collect: '30000' }))).toEqual([400, 'SHIP_COLLECT_OFF']);
    expect([await soDon(), (await ct(true)).ship_collect]).toEqual([n, true]);
  });

  it('tiền ship không vào tổng đơn, thuế và phần thu của đơn; tiền thối tính trên cả lần thu; xem lại vẫn đúng', async () => {
    const s = await k.ok(ban([{ method: 'TM', amount: '130000', tendered: '150000' }], { ship_collect: '30000', expected_total: '100000' })) as Row;
    const view = (x: Row) => [x.totals.total, x.paid_total, x.change, x.payment_status, x.payments.map((p: Row) => [p.method, p.amount, p.tendered]), x.ship];
    const mong = ['100000', '100000', '20000', 'paid', [['TM', '100000', '120000']], { amount: '30000', payments: [{ method: 'TM', amount: '30000' }] }];
    expect(view(s)).toEqual(mong);
    expect(view(await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${s.sale_id}`)))).toEqual(mong);
    expect((await k.ok(ban([{ method: 'TM', amount: '100000' }])) as Row).ship).toBeNull();
  });

  it('tiền mặt cắt trước, thiếu mới tới hình thức sau; tiền mặt chỉ đủ tiền ship thì đơn không còn dòng tiền mặt mà tiền thối vẫn đúng', async () => {
    const a = await k.ok(ban([{ method: 'CK', amount: '110000' }, { method: 'TM', amount: '20000' }], { ship_collect: '30000' })) as Row;
    expect([a.payments.map((p: Row) => [p.method, p.amount]), a.ship.payments]).toEqual([[['CK', '100000']], [{ method: 'TM', amount: '20000' }, { method: 'CK', amount: '10000' }]]);
    const b = await k.ok(ban([{ method: 'CK', amount: '100000' }, { method: 'TM', amount: '30000', tendered: '50000' }], { ship_collect: '30000' })) as Row;
    expect([b.payments.map((p: Row) => p.method), b.change, (await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${b.sale_id}`)) as Row).change]).toEqual([['CK'], '20000', '20000']);
  });

  it('không ghi nợ tiền ship, không để chờ QR, không dùng voucher; trả thiếu, số lẻ đồng, hình thức lặp hay lạ: từ chối và không ghi đơn', async () => {
    await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, reason: 'thử' }));
    const n = await soDon(), sh = { ship_collect: '30000' };
    expect([
      await loi(ban([{ method: 'TM', amount: '20000' }], { ...sh, debt: '110000', partner_name: 'Khách', partner_phone: '0976000009' })),
      await loi(ban([{ method: 'QR', amount: '130000' }], { ...sh, qr_wait: true })),
      await loi(ban([{ method: 'VOUCHER', amount: '130000', reference: 'V1' }], sh)),
      await loi(ban([{ method: 'TM', amount: '100000' }], sh)),
      await loi(ban([{ method: 'TM', amount: '100000.5' }], { ship_collect: '0.5' })),
      await loi(ban([{ method: 'TM', amount: '30000' }, { method: 'TM', amount: '100000' }], sh)),
      await loi(ban([{ method: 'MOMO', amount: '30000' }, { method: 'TM', amount: '100000' }], sh)),
      await loi(ban([{ method: 'TM', amount: '50000', tendered: '60000' }], { ...sh, debt: '80000', partner_name: 'Khách', partner_phone: '0976000009' })),
    ]).toEqual([[400, 'SHIP_NOT_COLLECTED'], [400, 'SHIP_NOT_COLLECTED'], [400, 'SHIP_NOT_COLLECTED'], [400, 'PAYMENT_MISMATCH'], [400, 'SHIP_AMOUNT'], [400, 'PAYMENT_METHOD_DUPLICATE'], [400, 'PAYMENT_METHOD_INVALID'], [400, 'DEBT_MISMATCH']]);
    expect(await soDon()).toBe(n);
  });

  it('đổi hàng thì không thu tiền ship, phiếu trả cũng không ghi', async () => {
    const s = await k.ok(ban([{ method: 'TM', amount: '100000' }])) as Row, tra = async () => (await pgq('SELECT count(*)::int AS n FROM kiot_return WHERE tenant_id = $1', [A]))[0]!.n, n = await tra();
    const r = await k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q, return: { sale_no: s.sale_no, lines: [{ line_key: '1', qty: '1' }], reason: 'Khách đổi' }, order: { lines: [{ line_key: 'n', item_id: AO, qty: '2' }], payments: [{ method: 'TM', amount: '130000' }], ship_collect: '30000' } });
    expect([r.statusCode, r.json().error.details.code, await tra()]).toEqual([400, 'EXCHANGE_NO_SHIP', n]);
  });

  it('ca bán: tiền ship vào két và hình thức thu, đứng dòng riêng, không vào doanh thu; đơn chờ bị huỷ thì trả khách cả tiền ship và ca không tính', async () => {
    await k.ok(k.goi('tn', 'POST', '/kiot/ca/mo', { quay: Q, opening_cash: '500000' }));
    const mat = async () => Number(((await k.ok(k.goi('ql', 'GET', '/kiot/bao-cao/tong-quan'))) as Row).by_method.find((m: Row) => m.method === 'TM').amount), truoc = await mat();
    await k.ok(ban([{ method: 'TM', amount: '130000' }], { ship_collect: '30000' }));
    expect(await mat() - truoc).toBe(130000); // tổng quan: tiền thu theo hình thức gồm tiền ship, như ca
    const cho = await k.ok(ban([{ method: 'TM', amount: '50000' }, { method: 'QR', amount: '80000' }], { ship_collect: '30000', qr_wait: true })) as Row;
    expect([cho.sale_status, cho.paid_total, cho.qr.amount, cho.ship.amount]).toEqual(['awaiting_payment', '20000', '80000', '30000']);
    expect((await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${cho.sale_id}/huy`, {})) as Row).refund_due).toBe('50000');
    const c = await k.ok(k.goi('tn', 'GET', `/kiot/ca?quay=${Q}`)) as Row;
    expect([c.total, c.by_payment, c.ship_collected, c.expected_cash]).toEqual(['100000', [{ method: 'TM', amount: '130000' }], '30000', '630000']);
  });
});
