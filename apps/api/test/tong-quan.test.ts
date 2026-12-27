// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:44 PM Johnny Chu - Chu Hoàng Anh] L4-TQ — số liệu Thống kê bán hàng qua API thật trên PostgreSQL thử: đơn, trả, đổi hàng, ghi nợ, kênh, giờ, chương trình, hàng bán chạy.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

type Row = Record<string, any>;
const A = 1_370_000 + (Date.now() % 9000), B = A + 10000, D0 = day(0), D1 = day(-1);
let k: Awaited<ReturnType<typeof khung>>, X = '', Y = '', G = '', giam = '', tang = '';
const tq = (q = '', ten = 'tn') => k.goi(ten, 'GET', `/kiot/bao-cao/tong-quan${q}`), xem = (q = '', ten = 'tn'): Promise<Row> => k.ok(tq(q, ten));
const dong = (item_id: string, qty: string, line_key = 'a') => ({ line_key, item_id, qty });
const ban = (quay: string, body: Row): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: quay + k.RUN, ...body }));
const gio = (id: string, d: string, h: string) => pgq('UPDATE kiot_sale SET business_date = $3, created_at = $4 WHERE tenant_id = $1 AND doc_ref = $2', [A, id, d, `${d}T${h}:00+07:00`], true);

beforeAll(async () => {
  k = await khung('kiottq', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN1'] }, khac: { tenant: B, role: 'kiot_quan_ly' }, la: { tenant: A, role: 'kiot_thu_ngan', bo: ['kiot:ban-hang-xem'] } });
  await k.quay(A, `A${k.RUN}`, `K${k.RUN}`, 'CN1'); await k.quay(A, `B${k.RUN}`, `K${k.RUN}`, 'CN2'); await k.quay(B, `A${k.RUN}`, `K${k.RUN}`, 'CN1');
  [X, Y, G] = [await k.hang('ql', `X${k.RUN}`, `K${k.RUN}`, '100', [{ unit: 'Lốc', ratio: 4 }]), await k.hang('ql', `Y${k.RUN}`, `K${k.RUN}`, '100'), await k.hang('ql', `G${k.RUN}`, `K${k.RUN}`, '100')];
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, manual_promo_all: true, reason: 'thử thống kê' }));
  const ct = async (code: string, kind: string, rules: object[]) => String((await k.ok(k.goi('ql', 'POST', '/kiot/khuyen-mai', { code, name: `CT ${code}`, kind, rules, active: true, allow_stack: true }))).id);
  giam = await ct('GIAM10', 'percent', [{ type: 'percent', item_id: X, pct: '10' }]); tang = await ct('TANG', 'buy_get', [{ type: 'buy_get', buy: [{ item_id: Y, qty: '2' }], gifts: [{ item_id: G, qty: 1 }] }]);
  const km = async (lines: object[]) => { const g = await k.ok(k.goi('ql', 'POST', '/kiot/ban-hang/bao-gia', { quay: `A${k.RUN}`, lines, promo: {} })); const chon = await k.ok(k.goi('ql', 'POST', '/kiot/ban-hang/bao-gia', { quay: `A${k.RUN}`, lines, promo: { selected: g.promo.rows.map((r: Row) => r.key) } })); return { lines, promo: { selected: chon.promo.selected, fingerprint: chon.promo.fingerprint } }; };
  // 9 giờ: X3 giảm 10% + Y4 tặng 2 G = 670.000, thu 470.000 và ghi nợ 200.000; hôm qua, để riêng ngày
  const s1 = await ban('A', { ...(await km([dong(X, '3'), dong(Y, '4', 'b')])), payments: [{ method: 'TM', amount: '300000' }, { method: 'CK', amount: '170000' }], debt: '200000', partner_name: 'Chị Hoa', partner_phone: '0955000031' });
  const s2 = await ban('A', { lines: [dong(Y, '1')], payments: [{ method: 'CK', amount: '100000' }], source: 'ZALO' }), s3 = await ban('A', { lines: [dong(Y, '2')], payments: [{ method: 'TM', amount: '200000' }], source: 'ZALO' });
  await gio(s1.sale_id, D1, '09:59'); await gio(s2.sale_id, D1, '00:10'); await gio(s3.sale_id, D1, '09:00');
  await ban('A', { lines: [dong(Y, '9')], payments: [{ method: 'QR', amount: '900000' }], qr_wait: true }); // chờ tiền
  const s5 = await ban('B', { lines: [dong(Y, '5')], payments: [{ method: 'TM', amount: '500000' }], source: 'HOTLINE' }); // chi nhánh khác, hôm nay khách trả ở CN1
  for (const branch of ['CN1', 'CN2']) await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/tra-hang', { branch, tax_code: '0101243150', bad_kho: '', return_days: null, accept_other: true, reason: 'hai cửa hàng cùng mã số thuế' })); // L2-TRA-DUYET
  await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: `A${k.RUN}`, sale_no: s5.sale_no, refund_method: 'TM', reason: 'đổi ý', lines: [{ line_key: 'a', qty: '1' }] }));
  // đổi hàng hôm nay: trả 1 Y của đơn Zalo, mua 3 Y ⇒ đối trừ 100.000, thu 200.000
  await k.ok(k.goi('ql', 'POST', '/kiot/doi-hang', { quay: `A${k.RUN}`, return: { sale_no: s3.sale_no, reason: 'đổi mẫu', lines: [{ line_key: 'a', qty: '1' }] }, order: { lines: [dong(Y, '3', 'n')], payments: [{ method: 'TM', amount: '200000' }] } }));
});
afterAll(() => k?.dong());

describe('L4-TQ thống kê bán hàng', () => {
  it('một ngày: số đơn, tiền bán, thuế, khuyến mãi, hình thức thu và phần ghi nợ; đơn chờ tiền và chi nhánh khác không tính', async () => {
    const r = await xem(`?from=${D1}&to=${D1}`);
    expect(r).toMatchObject({ chi_nhanh: 'CN1', from: D1, to: D1, orders: 3, total: '970000', promo: '30000', credit: '200000', offset: '0', returns: { count: 0, total: '0', refunded: '0' } });
    expect(Number(r.tax)).toBeGreaterThan(71_000); expect(Number(r.tax)).toBeLessThan(72_500); // 8% đã gồm trong 970.000
    expect(r.by_method).toEqual([{ method: 'TM', amount: '500000' }, { method: 'CK', amount: '270000' }]);
  });
  it('theo giờ cửa hàng, theo kênh, theo chương trình kèm số quà, 10 mặt hàng bán chạy theo tiền', async () => {
    const r = await xem(`?from=${D1}&to=${D1}`);
    expect(r.by_hour).toEqual([{ hour: 0, orders: 1, total: '100000' }, { hour: 9, orders: 2, total: '870000' }]);
    expect(r.by_source).toEqual([{ code: 'GAN_SHOP', name: 'Gần shop', orders: 1, total: '670000', returns: '0' }, { code: 'ZALO', name: 'Zalo', orders: 2, total: '300000', returns: '0' }]);
    expect(r.by_promo).toEqual([{ id: giam, code: 'GIAM10', name: 'CT GIAM10', orders: 1, discount: '30000', gift_qty: '0' }, { id: tang, code: 'TANG', name: 'CT TANG', orders: 1, discount: '0', gift_qty: '2' }]);
    expect(r.top.map((x: Row) => [x.sku, x.qty, x.total])).toEqual([[`Y${k.RUN}`, '7', '700000'], [`X${k.RUN}`, '3', '270000'], [`G${k.RUN}`, '2', '0']]);
  });
  it('hàng trả vào kênh của đơn gốc, kể cả đơn gốc của chi nhánh khác; đổi hàng thì phần đối trừ không phải tiền trả khách', async () => {
    const r = await xem();
    expect(r).toMatchObject({ from: D0, to: D0, orders: 1, total: '300000', offset: '100000', credit: '0', by_method: [{ method: 'TM', amount: '200000' }], returns: { count: 2, total: '200000', refunded: '100000' } });
    expect(r.by_source).toEqual([{ code: 'GAN_SHOP', name: 'Gần shop', orders: 1, total: '300000', returns: '0' }, { code: 'HOTLINE', name: 'Hotline', orders: 0, total: '0', returns: '100000' }, { code: 'ZALO', name: 'Zalo', orders: 0, total: '0', returns: '100000' }]);
  });
  it('khoảng sai 400; chi nhánh khác 403, thiếu quyền 403, quản lý phải chọn chi nhánh; cửa hàng khác không thấy gì', async () => {
    expect([(await tq(`?from=${D0}&to=${D1}`)).statusCode, (await tq('?chi_nhanh=CN2')).statusCode, (await tq('', 'la')).statusCode, (await tq('', 'ql')).statusCode]).toEqual([400, 403, 403, 400]);
    expect(await xem('?chi_nhanh=CN1', 'khac')).toMatchObject({ orders: 0, total: '0', by_method: [], by_hour: [], by_source: [], by_promo: [], top: [] });
  });
});
