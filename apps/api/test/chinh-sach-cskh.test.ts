// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:35 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-3 — sổ chăm sóc khách hàng và chương trình bán hàng đang chạy hôm nay qua API thật trên PostgreSQL thử.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

type Row = Record<string, any>;
const A = 1_340_000 + (Date.now() % 9000), B = A + 10000, D0 = day(0), D1 = day(-1);
let k: Awaited<ReturnType<typeof khung>>, X = '', Y = '', s1: Row, s2: Row, s3: Row;
const cs = (q = '', ten = 'tn') => k.goi(ten, 'GET', `/kiot/bao-cao/cham-soc-khach?from=${D1}&to=${D0}${q}`), xem = (q = '', ten = 'tn'): Promise<Row> => k.ok(cs(q, ten));
const ban = (quay: string, body: Row): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: quay + k.RUN, ...body }));
const chay = (q = '', ten = 'tn') => k.goi(ten, 'GET', `/kiot/bao-cao/chinh-sach${q}`), dangChay = async (q = '', ten = 'tn'): Promise<Row> => k.ok(chay(q, ten));
const ct = (code: string, them: Row = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/khuyen-mai', { code, name: `CT ${code}`, kind: 'percent', active: true, allow_stack: false, rules: [{ type: 'percent', item_id: X, pct: '10' }], ...them }));
/** Giờ Việt Nam của một ngày, dạng ISO. */
const gio = (d: string, h: string) => new Date(`${d}T${h}:00+07:00`).toISOString();

beforeAll(async () => {
  k = await khung('kiotbcc', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN1'] }, khac: { tenant: B, role: 'kiot_quan_ly' }, xem: { tenant: A, role: 'kiot_thu_ngan', bo: ['kiot:ban-hang-lap'] }, la: { tenant: A, role: 'kiot_thu_ngan', bo: ['kiot:ban-hang-xem'] } });
  await k.quay(A, `A${k.RUN}`, `K${k.RUN}`, 'CN1'); await k.quay(A, `B${k.RUN}`, `K${k.RUN}`, 'CN2'); await k.quay(B, `A${k.RUN}`, `K${k.RUN}`, 'CN1');
  X = await k.hang('ql', `X${k.RUN}`, `K${k.RUN}`, '100', [{ unit: 'Lốc', ratio: 4 }]); Y = await k.hang('ql', `Y${k.RUN}`, `K${k.RUN}`, '100');
  await k.ok(k.goi('ql', 'POST', '/kiot/gia', { item_id: X, unit: 'Lốc', kho: '', gia: '380000' }));
  await k.ok(k.goi('ql', 'POST', '/kiot/khach', { phone: '0955000021', name: 'Chị Mai', address: '5 Hàng Bài', birthday: '1990-02-28' }));
  s1 = await ban('A', { lines: [{ line_key: 'a', item_id: X, unit: 'Lốc', qty: '2' }, { line_key: 'b', item_id: Y, qty: '1' }], payments: [{ method: 'TM', amount: '860000' }], partner_code: '0955000021', partner_name: 'Chị Mai', partner_phone: '0955000021', note: 'giao chiều' });
  s2 = await ban('A', { lines: [{ line_key: 'a', item_id: Y, qty: '3' }], payments: [{ method: 'TM', amount: '300000' }] });
  s3 = await ban('A', { lines: [{ line_key: 'a', item_id: Y, qty: '7' }], payments: [{ method: 'QR', amount: '700000' }], qr_wait: true }); // còn chờ tiền
  await ban('B', { lines: [{ line_key: 'a', item_id: Y, qty: '4' }], payments: [{ method: 'TM', amount: '400000' }] });
  await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: `A${k.RUN}`, sale_no: s1.sale_no, refund_method: 'TM', reason: 'đổi ý', lines: [{ line_key: 'a', qty: '1' }] }));
});
afterAll(() => k?.dong());

describe('L4-BCB sổ chăm sóc khách hàng', () => {
  it('một dòng một mặt hàng đã bán, số lượng quy về ĐVT cơ bản, kèm địa chỉ và ngày sinh trong hồ sơ; phiếu trả, đơn chờ tiền và chi nhánh khác không có', async () => {
    const r = await xem();
    expect(r).toMatchObject({ chi_nhanh: 'CN1', from: D1, to: D0, total: 3, customers: 1, sums: { qty: '12' } });
    expect(r.items.map((x: Row) => [x.doc, x.sku, x.qty, x.base_unit])).toEqual([[s2.sale_no, `Y${k.RUN}`, '3', 'Chai'], [s1.sale_no, `X${k.RUN}`, '8', 'Chai'], [s1.sale_no, `Y${k.RUN}`, '1', 'Chai']]); // mới nhất trước
    expect(r.items[1]).toMatchObject({ key: `${s1.sale_id}:a`, sale_id: s1.sale_id, partner_code: '0955000021', partner_name: 'Chị Mai', partner_phone: '0955000021', address: '5 Hàng Bài', birthday: '1990-02-28', note: 'giao chiều' });
    expect(r.items[0]).toMatchObject({ address: '', birthday: null });
    expect(r.items.some((x: Row) => x.sale_id === s3.sale_id)).toBe(false);
  });
  it('tìm theo phiếu, hàng, khách trên cả khoảng; chia trang nối tiếp, tổng không đổi theo trang', async () => {
    const ma = async (q: string) => (await xem(`&q=${encodeURIComponent(q)}`)).total;
    expect([await ma(s1.sale_no), await ma(`Y${k.RUN}`), await ma('chị mai'), await ma('0955000021'), await ma('%')]).toEqual([2, 2, 2, 2, 0]);
    await pgq("UPDATE kiot_sale SET partner_phone = '0911222333' WHERE tenant_id = $1 AND doc_ref = $2", [A, s2.sale_id], true); expect(await ma('0911222')).toBe(1); await pgq("UPDATE kiot_sale SET partner_phone = '' WHERE tenant_id = $1 AND doc_ref = $2", [A, s2.sale_id], true);
    const p1 = await xem('&page_size=2'), p2 = await xem('&page_size=2&page=2');
    expect([p1.items.length, p2.items.length, p2.total, p2.customers, p2.sums]).toEqual([2, 1, 3, 1, { qty: '12' }]);
    expect([...p1.items, ...p2.items]).toEqual((await xem()).items);
  });
  it('có thông tin khách nên cần quyền lập đơn; chi nhánh khác 403; cửa hàng khác không thấy gì', async () => {
    expect([(await cs('', 'xem')).statusCode, (await cs('&chi_nhanh=CN2')).statusCode, (await cs('', 'ql')).statusCode]).toEqual([403, 403, 400]);
    expect((await xem('&chi_nhanh=CN1', 'khac')).total).toBe(0);
  });
});

describe('L4-BCB chương trình bán hàng đang chạy', () => {
  it('chỉ chương trình bật, đúng chi nhánh, còn hiệu lực trong hôm nay theo giờ cửa hàng, có áp cho đơn lẻ; ưu tiên trước', async () => {
    const co = [['MOI', { priority: 5 }], ['CN1', { branches: ['CN1'], priority: 6 }], ['TOI', { start_at: gio(D0, '23:59'), priority: 7 }], ['SANG', { start_at: gio(day(-3), '08:00'), end_at: gio(D0, '00:30'), priority: 8 }], ['LE', { options: { order_types: ['wholesale', 'retail'] }, priority: 1 }]] as const;
    const khong = [['CN2', { branches: ['CN2'] }], ['MAI', { start_at: gio(day(1), '00:00') }], ['QUA', { end_at: gio(D0, '00:00') }], ['SI', { options: { order_types: ['wholesale'] } }], ['TAT', { active: false }]] as const;
    for (const [c, o] of [...khong, ...co]) await ct(c, o);
    const r = await dangChay();
    expect(r).toMatchObject({ at: D0, chi_nhanh: 'CN1', products: [{ item_id: X, sku: `X${k.RUN}`, name: `Hàng X${k.RUN}` }] });
    expect(r.items.map((x: Row) => x.code)).toEqual(['LE', 'MOI', 'CN1', 'TOI', 'SANG']);
    expect(r.items[4]).toMatchObject({ name: 'CT SANG', kind: 'percent', from: day(-3), to: D0, branches: [], auto_apply: true, allow_stack: false, version: 1, problem: '', rules: [{ type: 'percent', item_id: X, pct: '10' }] });
    expect([r.items[1].from, r.items[1].to]).toEqual([null, null]);
    expect((await dangChay('?chi_nhanh=CN2', 'ql')).items.map((x: Row) => x.code).sort()).toEqual(['CN2', 'LE', 'MOI', 'SANG', 'TOI']);
  });
  it('điều kiện lô, kênh bán và thông tin khách bắt buộc tới màn nguyên vẹn', async () => {
    await pgq('UPDATE kiot_khuyen_mai SET active = false WHERE tenant_id = $1', [A], true);
    const options = { channels: ['ZALO'], channel_kinds: ['online'], require_customer: ['phone'] }, rules = [{ type: 'percent', item_id: X, pct: '10', lots: { exp_within_days: 30 } }];
    await ct('LO', { options, rules });
    expect((await dangChay()).items).toMatchObject([{ code: 'LO', problem: '', options, rules }]);
  });
  it('kết thúc đúng 0 giờ thì ngày cuối là hôm trước', async () => {
    await pgq('UPDATE kiot_khuyen_mai SET active = false WHERE tenant_id = $1', [A], true);
    await ct('BIEN', { start_at: gio(D1, '00:00'), end_at: gio(day(3), '00:00') });
    expect((await dangChay()).items.map((x: Row) => [x.from, x.to])).toEqual([[D1, day(2)]]);
  });
  it('luật không đọc được hoặc mặt hàng không còn trong danh mục thì vẫn hiện chương trình kèm mã lỗi, không ném lỗi', async () => {
    await pgq('UPDATE kiot_khuyen_mai SET active = false WHERE tenant_id = $1', [A], true);
    const a = await ct('HONG', { priority: 1 }), b = await ct('MAT', { priority: 2 }), c = await ct('LECH', { priority: 3 }), d = await ct('OPT', { priority: 4 }), e = await ct('DK', { priority: 5, options: { scope_items: [Y] } }), la = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
    const sua = (id: string, cot: string, v: unknown) => pgq(`UPDATE kiot_khuyen_mai SET ${cot} = $3::jsonb WHERE tenant_id = $1 AND id = $2`, [A, id, JSON.stringify(v)], true);
    await sua(a.id, 'rules', [{ type: 'la' }]); await sua(b.id, 'rules', [{ type: 'percent', item_id: la, pct: '5' }]); await sua(c.id, 'rules', [{ type: 'order_gift', gifts: [{ item_id: X, qty: 1 }] }]); await sua(d.id, 'options', { weekdays: 'hai' });
    const xemLoi = async () => { const r = await dangChay(); return [r.items.map((x: Row) => [x.code, x.problem, x.rules.length]), r.products.map((x: Row) => x.sku)]; };
    expect(await xemLoi()).toEqual([[['HONG', 'RULES', 0], ['MAT', 'ITEMS', 1], ['LECH', 'RULES', 0], ['OPT', 'RULES', 0], ['DK', '', 1]], [`X${k.RUN}`, `Y${k.RUN}`]]);
    await sua(e.id, 'options', { scope_items: [la] });
    expect((await xemLoi())[0]![4]).toEqual(['DK', 'ITEMS', 1]);
  });
  it('chi nhánh khác 403, thiếu quyền 403, cửa hàng khác không thấy gì', async () => {
    expect([(await chay('?chi_nhanh=CN2')).statusCode, (await chay('', 'la')).statusCode]).toEqual([403, 403]);
    expect(await dangChay('?chi_nhanh=CN1', 'khac')).toMatchObject({ items: [], products: [] });
  });
});
