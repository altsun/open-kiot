// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:17 PM Johnny Chu - Chu Hoàng Anh] L2-DS — các cột màn Đơn hàng cần từ kiot.sale.list (open-pos orders/orderRows.ts:52-76): SĐT, hình thức thu, đã thu, còn nợ, số món, giờ lập, người lập, trạng thái.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 990000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', ITEM = '';
const ban = (payments: object[], o: object = {}) => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: ITEM, qty: '1' }], payments, ...o }));
const ds = async (q = '') => k.ok(k.goi('tn', 'GET', `/kiot/ban-hang?quay=${Q}${q}`));

beforeAll(async () => {
  k = await khung('kiotds', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  Q = `DS${k.RUN}`;
  await k.quay(A, Q, `KD${k.RUN}`);
  ITEM = await k.hang('ql', `DS${k.RUN}`, `KD${k.RUN}`, '100');
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, manual_promo_all: true, reason: 'thử danh sách' }));
});
afterAll(() => k?.dong());

describe('L2-DS danh sách đơn cho màn Đơn hàng', () => {
  it('nhiều hình thức + ghi nợ: đủ cột, đúng số; số món cộng cả hàng tặng', async () => {
    const s = await ban([{ method: 'TM', amount: '100000', tendered: '100000' }, { method: 'CK', amount: '50000' }], { debt: '50000', partner_name: 'Chị Lan', partner_phone: '0909000001',
      lines: [{ line_key: '1', item_id: ITEM, qty: '2' }, { line_key: '2', item_id: ITEM, qty: '1', is_gift: true, manual_reason: 'Quà khai trương' }] });
    const [d] = (await ds()).items, g = await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${s.sale_id}`));
    expect(d).toEqual({ sale_id: s.sale_id, sale_no: s.sale_no, printed_no: s.sale_no, business_date: s.business_date, quay: Q, partner_name: 'Chị Lan', partner_phone: '0909000001', total: '200000', sale_status: 'confirmed',
      payment_status: 'partially_paid', accounting_status: 'not_configured', payments: [{ method: 'TM', amount: '100000' }, { method: 'CK', amount: '50000' }], paid_total: '150000', debt: '50000', debt_collected: '0', debt_remaining: '50000', offset: '0', qr_waiting: '0',
      items: '3', created_at: g.created_at, created_by_name: 'tn', note: '', source_code: 'GAN_SHOP', source_name: 'Gần shop', z_code: '', print_count: 0 });
    expect(g).toMatchObject({ created_by_name: 'tn', created_by: 'user:tn' });
  });

  it('đơn chờ QR tách phần chưa về; huỷ rồi thì đã thu và còn nợ là 0; đơn cũ chưa có tên người lập thì trống', async () => {
    const s = await ban([{ method: 'TM', amount: '30000' }, { method: 'QR', amount: '50000' }], { qr_wait: true, debt: '20000', partner_name: 'Anh Ba', partner_phone: '0909000002' });
    expect((await ds()).items[0]).toMatchObject({ sale_status: 'awaiting_payment', paid_total: '30000', qr_waiting: '50000', debt: '20000', payments: [{ method: 'TM', amount: '30000' }] });
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${s.sale_id}/huy`, {}));
    await pgq(`UPDATE kiot_sale SET created_by_name = '' WHERE doc_ref = $1`, [s.sale_id]);
    expect((await ds()).items[0]).toMatchObject({ sale_status: 'voided', paid_total: '0', debt: '0', qr_waiting: '0', total: '100000', created_by_name: '' });
  });

  it('phân trang như cũ: hai trang, không lặp, không sót; khoản thu và số món không lẫn sang đơn khác', async () => {
    for (const q of ['1', '2', '3']) await ban([{ method: 'TM', amount: `${q}00000` }], { lines: [{ line_key: '1', item_id: ITEM, qty: q }] });
    const all = (await ds()).items as { sale_no: string; items: string; paid_total: string; payments: object[] }[], p1 = await ds('&limit=3'), p2 = await ds(`&limit=3&cursor=${p1.next_cursor}`);
    expect([...p1.items, ...p2.items]).toEqual(all);
    expect(all.slice(0, 3).map((x) => [x.items, x.paid_total, x.payments.length])).toEqual([['3', '300000', 1], ['2', '200000', 1], ['1', '100000', 1]]);
  });
});
