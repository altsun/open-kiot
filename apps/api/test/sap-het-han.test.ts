// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:34 PM Johnny Chu - Chu Hoàng Anh] L4-HAN-DUNG — hàng sắp hết hạn qua HTTP thật trên PostgreSQL. Kỳ vọng theo open-pos@104b3075 include/class-tgs-pos-expiring-products.php:21.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_080_000 + (Date.now() % 9000), B = A + 10_000;
type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let k: Awaited<ReturnType<typeof khung>>, K1 = '', K2 = '', S = '', C = '', T = '', H = '';
const lo = (lot_no: string, exp_date: string | null, qty: string) => ({ lot_no, exp_date, qty });
const dem = (kho: string, item_id: string, counted: string, lots?: object[]) => k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho, lines: [{ item_id, counted, ...(lots ? { lots } : {}) }] }));
const xem = (q = '', ten = 'tn') => k.goi(ten, 'GET', `/kiot/ton-kho/sap-het-han?chi_nhanh=CN1${q}`);
const gon = async (q = '') => (await k.ok(xem(q))).products.map((p: O) => [p.sku.slice(0, 1), p.total_qty, p.entries.map((e: O) => `${e.lot_no}:${e.quantity}:${e.days_remaining}`).join(' ')]);

beforeAll(async () => {
  k = await khung('kiothd', { ql: { tenant: A, role: 'kiot_quan_ly' }, ql2: { tenant: A, role: 'kiot_quan_ly' }, tn: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN1'] }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] }, la: { tenant: B, role: 'kiot_quan_ly' } });
  [K1, K2] = [`K1${k.RUN}`, `K2${k.RUN}`]; await k.quay(A, `A${k.RUN}`, K1, 'CN1'); await k.quay(A, `B${k.RUN}`, K2, 'CN1'); await k.quay(A, `C${k.RUN}`, `K3${k.RUN}`, 'CN2'); await k.quay(B, `D${k.RUN}`, `K4${k.RUN}`, 'CN1');
  S = await k.hang('ql', `S${k.RUN}`, K1, '0'); C = await k.hang('ql', `C${k.RUN}`, K1, '7'); T = await k.hang('ql', `T${k.RUN}`, K1, '0'); H = await k.hang('ql', `H${k.RUN}`, K1, '0');
  await dem(K1, S, '6', [lo('GAN', day(5), '2'), lo('XA', day(90), '3')]); await dem(K2, S, '4', [lo('GAN', day(5), '1.5'), lo('QUA', day(-3), '2.5')]); await dem(K1, T, '2', [lo('T1', day(31), '2')]);
});
afterAll(() => k?.dong());

describe('L4-HAN-DUNG hàng sắp hết hạn', () => {
  it('mặc định: mọi hàng còn tồn, gồm hàng không hạn; mỗi hàng các lô gần hạn trước, cùng lô ở hai kho của chi nhánh gộp lại; hết tồn thì không có; xếp theo tên', async () => {
    expect(await gon()).toEqual([['C', '7', ':7:null'], ['S', '10', 'QUA:2.5:-3 GAN:3.5:5 XA:3:90 :1:null'], ['T', '2', 'T1:2:31']]); expect(H).toBeTruthy();
  });

  it('30 ngày, chỉ hàng có hạn: gồm hàng đã quá hạn, bỏ lô xa và hàng không hạn; đúng 31 ngày thì có khi hỏi 31; số tổng theo phần đang hiện', async () => {
    const r = await k.ok(xem('&days=30&hsd_filter=has_hsd'));
    expect(r).toMatchObject({ khos: [K1, K2], days_filter: 30, hsd_filter: 'has_hsd', summary: { total_products: 1, total_entries: 2, total_qty: '6' } });
    expect(r.products).toEqual([{ item_id: S, sku: `S${k.RUN}`, name: `Hàng S${k.RUN}`, unit: 'Chai', sale_price: '100000', total_qty: '6', actual_stock: '10', max_qty: null, earliest_exp_date: day(-3), min_days_remaining: -3, strategic_group: null,
      entries: [{ lot_no: 'QUA', exp_date: day(-3), quantity: '2.5', days_remaining: -3 }, { lot_no: 'GAN', exp_date: day(5), quantity: '3.5', days_remaining: 5 }] }]);
    expect(await gon('&days=31&hsd_filter=has_hsd')).toEqual([['S', '6', 'QUA:2.5:-3 GAN:3.5:5'], ['T', '2', 'T1:2:31']]);
    expect(await gon('&days=30')).toEqual([['C', '7', ':7:null'], ['S', '7', 'QUA:2.5:-3 GAN:3.5:5 :1:null']]);
  });

  it('hàng thuộc nhóm chiến lược đứng trước, theo đường dẫn nhóm rồi theo tên; nhóm ngừng dùng coi như không có; nhãn gồm mã và tên', async () => {
    const nhom = (ma: string, duong_dan: string, ten = '') => k.ok(k.goi('ql', 'POST', '/kiot/nhom-chien-luoc', { ma, duong_dan, ten })), gan = (item_id: string, nhom_cl: string, ai = 'ql') => k.goi(ai, 'POST', '/kiot/hang-ban', { item_id, tax_code: 'R08', nhom_cl });
    const [N1, N2, N3] = [`N1${k.RUN}`, `N2${k.RUN}`, `N3${k.RUN}`]; await nhom(N1, '', 'Sữa'); await nhom(N2, ' B / 02 '); await nhom(N3, 'a/9', 'Bỉm'); await nhom(`N4${k.RUN}`, 'b/01');
    const moi = async (c: string) => { const r = await k.ok(k.goi('ql', 'POST', '/catalog/item', { code: `${c}${k.RUN}`, name: `Hàng ${c}${k.RUN}`, uom: 'Chai' })); return String(r.item_id ?? r.id); }, X = await moi('X'), Y = await moi('Y'); await dem(K1, X, '1'); await dem(K1, Y, '1');
    const sai = await gan(X, 'KHONG-CO'); expect([sai.statusCode, sai.body]).toEqual([400, expect.stringContaining('Chưa có nhóm này')]); expect((await gan(X, N3, 'tn')).statusCode).toBe(403);
    await k.ok(gan(X, N3)); await k.ok(gan(Y, N2)); for (const [i, g] of [[S, N1], [T, `N4${k.RUN}`]]) await pgq('UPDATE kiot_hang_ban SET nhom_cl = $3 WHERE tenant_id = $1 AND item_id = $2', [A, i, g], true);
    const ds = async () => (await k.ok(xem())).products.map((p: O) => [p.sku.slice(0, 1), p.strategic_group?.label ?? null]);
    expect(await ds()).toEqual([['X', `${N3} - Bỉm`], ['T', `N4${k.RUN}`], ['Y', N2], ['S', `${N1} - Sữa`], ['C', null]]);
    await pgq('UPDATE kiot_nhom_chien_luoc SET ngung = true WHERE tenant_id = $1 AND ma <> $2', [A, N2], true);
    expect(await ds()).toEqual([['Y', N2], ['C', null], ['S', null], ['T', null], ['X', null]]);
    for (const i of [X, Y]) await dem(K1, i, '0');
  });

  it('có định mức tồn đang áp dụng của các kho; bán hết lô thì lô rời danh sách; kho bán quá phần lô còn hạn không trừ vào phần không lô của kho kia', async () => {
    const p = await k.ok(k.goi('ql', 'POST', '/kiot/ton-max/phieu', { kind: 'existing', chi_nhanh: 'CN1', title: 'Định mức', submit: true, lines: [{ line_key: 'a', item_id: T, max: '20' }] }));
    await k.ok(k.goi('ql2', 'POST', '/kiot/ton-max/duyet', { doc_ref: p.doc_ref, version: p.version }));
    expect((await k.ok(xem())).products.find((x: O) => x.item_id === T).max_qty).toBe('20');
    await k.ok(k.goi('tn', 'POST', '/kiot/ban-hang', { quay: `A${k.RUN}`, lines: [{ line_key: '1', item_id: T, qty: '2' }], payments: [{ method: 'TM', amount: '200000' }] }));
    expect((await gon()).map((r: string[]) => r[0])).toEqual(['C', 'S']); expect(C).toBeTruthy();
    await k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: `B${k.RUN}`, lines: [{ line_key: '1', item_id: S, qty: '2' }], payments: [{ method: 'TM', amount: '200000' }] }));
    expect((await gon())[1]).toEqual(['S', '8.5', 'QUA:2.5:-3 GAN:2:5 XA:3:90 :1:null']);
  });

  it('một kho; chi nhánh khác 403, cửa hàng khác không thấy; số ngày ngoài 0–365 hoặc bộ lọc lạ ⇒ 400', async () => {
    const r = await k.ok(k.goi('tn', 'GET', `/kiot/ton-kho/sap-het-han?kho=${K2}&days=5`)); expect(r.products.map((p: O) => [p.item_id, p.actual_stock, p.total_qty])).toEqual([[S, '2', '2.5']]);
    expect([(await xem('', 'tn2')).statusCode, (await k.ok(xem('', 'la'))).products, (await xem('&days=366')).statusCode, (await xem('&days=-1')).statusCode, (await xem('&hsd_filter=x')).statusCode]).toEqual([403, [], 400, 400, 400]);
  });
});
