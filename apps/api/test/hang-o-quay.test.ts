// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 09:36 PM Johnny Chu - Chu Hoàng Anh] L4-DANH-MUC — hàng ở quầy qua API thật: thứ tự tìm của open-pos searchCatalog.ts, nhiều mã vạch, ĐVT bán được, hàng nội bộ 0đ, dòng lên hoá đơn theo ô Gửi thuế và Khai thuế.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

type Row = Record<string, any>;
const A = 1_370_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>, KHO = '', Q = '', V = '';
const tim = async (q: string, more = ''): Promise<Row[]> => (await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/hang?quay=${Q}&q=${encodeURIComponent(q)}${more}`))).items;
const sku = async (q: string) => (await tim(q)).map((x) => x.sku.replace(k.RUN, ''));
async function hang(ma: string, ten: string, o: { gia?: string; loc?: string; them?: Row } = {}): Promise<string> {
  const d = await k.ok(k.goi('ql', 'POST', '/catalog/item', { code: ma + k.RUN, name: ten, uom: 'Hộp' })), id = String(d.item_id ?? d.id);
  await k.ok(k.goi('ql', 'POST', '/kiot/hang-ban', { item_id: id, tax_code: 'R08', ...o.them }));
  if (o.gia) await k.ok(k.goi('ql', 'POST', '/kiot/gia', { item_id: id, unit: 'Hộp', kho: '', gia: o.gia }));
  if (o.loc) { await k.ok(k.goi('ql', 'POST', `/catalog/item/${id}/units`, { item_id: id, unit: 'Thùng', ratio: 12 })); await k.ok(k.goi('ql', 'POST', '/kiot/gia', { item_id: id, unit: 'Thùng', kho: KHO, gia: o.loc })); }
  await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: KHO, lines: [{ item_id: id, counted: '100' }] }));
  return id;
}
const ban = (lines: Row[], tien: string) => k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q, lines, payments: tien === '0' ? [] : [{ method: 'TM', amount: tien }] });

beforeAll(async () => {
  k = await khung('kiothq', { ql: { tenant: A, role: 'kiot_quan_ly' }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  KHO = `K${k.RUN}`; Q = `Q${k.RUN}`; V = String(Date.now());
  await k.quay(A, Q, KHO, 'CN1');
});
afterAll(() => k?.dong());

describe('L4-DANH-MUC tìm hàng ở quầy', () => {
  it('trùng mã, rồi mã bắt đầu bằng chuỗi gõ, rồi tên đủ mọi từ và tên bắt đầu bằng từ đầu đứng trước; không phân biệt hoa thường, dấu, thứ tự từ', async () => {
    await hang('SUA', 'Zeta'); await hang('SUA-X', 'Yến'); await hang('T2', 'Sữa tươi bò cười'); await hang('T1', 'Áo in hình sữa bò'); await hang('T3', 'Bò khô');
    expect(await sku(`sua${k.RUN}`)).toEqual(['SUA']);
    await pgq("UPDATE cc_items SET code = 'SUA' WHERE tenant_id = $1 AND code = $2", [A, `SUA${k.RUN}`], true);
    expect(await sku('sua')).toEqual(['SUA', 'SUA-X', 'T2', 'T1']);
    expect(await sku('bò sữa')).toEqual(['T1', 'T2']);
    expect(await sku('BO')).toEqual(['T3', 'T1', 'T2']);
    expect(await sku('sữa  trà')).toEqual([]);
  });
  it('mặc định tối đa 20 dòng', async () => {
    for (let i = 0; i < 22; i++) await k.ok(k.goi('ql', 'POST', '/catalog/item', { code: `N${i}${k.RUN}`, name: `Nhiều thứ ${i}`, uom: 'Hộp' }));
    expect(await tim('nhieu thu')).toHaveLength(20);
  });
  it('mặt hàng có nhiều mã vạch: quét mã nào cũng ra đúng hàng, kể cả khi một ô ghi hai mã cách nhau "/"; gõ thiếu số không phải là khớp', async () => {
    const id = await hang('MV', 'Tã dán'), ma = (code: string) => k.ok(k.goi('ql', 'POST', `/catalog/item/${id}/codes`, { kind: 'barcode', code }));
    await ma(`${V}1`); await ma(`${V}2`); await ma(`${V}3/${V}4`);
    for (const x of ['1', '2', '3', '4']) expect((await tim(V + x)).map((h) => [h.item_id, h.exact])).toEqual([[id, true]]);
    expect((await tim(V)).map((h) => [h.item_id, h.exact])).toEqual([[id, false]]);
  });
});

describe('L4-DANH-MUC giá và thuế của mặt hàng', () => {
  it('ĐVT bán được gồm ĐVT gốc và các ĐVT đã khai kèm giá riêng; chưa khai ĐVT nào thì chỉ có ĐVT gốc theo giá niêm yết', async () => {
    await hang('MOT', 'Một đơn vị', { gia: '10000' }); await hang('HAI', 'Hai đơn vị', { gia: '10000', loc: '110000' });
    expect((await tim('Một đơn vị'))[0]!.units).toEqual([{ unit: 'Hộp', ratio: '1', price_gross: '10000', decimal: false }]);
    expect((await tim('Hai đơn vị'))[0]!.units).toMatchObject([{ unit: 'Hộp', ratio: '1' }, { unit: 'Thùng', ratio: '12.000000', price_gross: '110000' }]);
  });
  it('ĐVT xếp theo tỉ lệ tăng dần, ĐVT bán chính đứng đầu; ĐVT chưa có giá vẫn có trong danh sách; thêm lại cùng tên là sửa, không thành hai dòng', async () => {
    const id = await hang('DV', 'Nhiều đơn vị'), dv = (unit: string, ratio: number, isDefault = false) => k.ok(k.goi('ql', 'POST', `/catalog/item/${id}/units`, { item_id: id, unit, ratio, isDefault }));
    const ds = async () => (await tim('Nhiều đơn vị'))[0]!.units.map((u: Row) => [u.unit, Number(u.ratio), u.price_gross]);
    await dv('Thùng', 48); await dv('Lốc', 4);
    expect(await ds()).toEqual([['Hộp', 1, null], ['Lốc', 4, null], ['Thùng', 48, null]]);
    await k.ok(k.goi('ql', 'POST', '/kiot/gia', { item_id: id, unit: 'Hộp', kho: '', gia: '10000' })); await dv('Lốc', 6, true);
    expect(await ds()).toEqual([['Lốc', 6, '60000'], ['Hộp', 1, '10000'], ['Thùng', 48, '480000']]);
  });
  it('hai ĐVT cùng tỉ lệ có giá riêng: bán theo tên nào lấy đúng giá tên đó; tên lạ thì từ chối chứ không đoán theo tỉ lệ', async () => {
    const id = await hang('CT', 'Cùng tỉ lệ', { gia: '1000' });
    for (const [unit, gia] of [['Vỉ', '9000'], ['Khay', '7000']]) { await k.ok(k.goi('ql', 'POST', `/catalog/item/${id}/units`, { item_id: id, unit, ratio: 10 })); await k.ok(k.goi('ql', 'POST', '/kiot/gia', { item_id: id, unit, kho: '', gia })); }
    const s = await k.ok(ban([{ line_key: 'a', item_id: id, unit: 'Khay', qty: '1' }, { line_key: 'b', item_id: id, unit: 'Vỉ', qty: '1' }], '16000'));
    expect(s.lines.map((l: Row) => [l.unit, l.gross, l.qty_base])).toEqual([['Khay', '7000', '10'], ['Vỉ', '9000', '10']]);
    const la = await ban([{ line_key: 'a', item_id: id, unit: 'Mâm', qty: '1' }], '7000'); expect(la.statusCode).toBeGreaterThanOrEqual(400); expect(la.statusCode).toBeLessThan(500);
  });
  it('hàng nội bộ bán 0đ ở mọi ĐVT dù đã khai giá hay chưa, dòng không lên hoá đơn; bán chung với hàng thường được', async () => {
    const nb = await hang('NB', 'Quà nội bộ', { gia: '50000', loc: '500000', them: { noi_bo: true } }), nb2 = await hang('NC', 'Nội bộ chưa giá', { them: { noi_bo: true } }), t = await hang('TH', 'Hàng bán kèm', { gia: '20000' });
    expect([(await tim('Quà nội bộ'))[0]!.units, (await tim('Nội bộ chưa giá'))[0]!.units].map((u) => u.map((x: Row) => [x.unit, x.price_gross]))).toEqual([[['Hộp', '0'], ['Thùng', '0']], [['Hộp', '0']]]);
    const s = await k.ok(ban([{ line_key: 'a', item_id: t, qty: '1' }, { line_key: 'b', item_id: nb, unit: 'Thùng', qty: '1' }, { line_key: 'c', item_id: nb2, qty: '2' }], '20000'));
    expect([s.totals.total, s.lines.map((l: Row) => [l.gross, l.send_tax])]).toEqual(['20000', [['20000', true], ['0', false], ['0', false]]]);
  });
  // L1-KHONG-GIA
  it('mã không gửi thuế chưa khai giá: hiện 0đ và bán kèm được; hàng gửi thuế chưa khai giá hoặc khai giá 0 thì hiện chưa có giá, chưa khai giá thì máy chủ từ chối', async () => {
    const z = await hang('KZ', 'Mã quà chưa giá', { them: { gui_thue: false } }), t = await hang('KT', 'Hàng kèm mã quà', { gia: '20000' }), n = await hang('KN', 'Hàng thuế chưa giá');
    await hang('K0', 'Hàng thuế giá không', { gia: '0' });
    const gia = async (ten: string) => (await tim(ten))[0]!.units.map((u: Row) => u.price_gross);
    expect([await gia('Mã quà chưa giá'), await gia('Hàng thuế chưa giá'), await gia('Hàng thuế giá không')]).toEqual([['0'], [null], [null]]);
    const s = await k.ok(ban([{ line_key: 'a', item_id: t, qty: '1' }, { line_key: 'b', item_id: z, qty: '2' }], '20000'));
    expect([s.totals.total, s.lines.map((l: Row) => [l.gross, l.send_tax, l.is_gift])]).toEqual(['20000', [['20000', true, false], ['0', false, false]]]);
    const r = await ban([{ line_key: 'a', item_id: t, qty: '1' }, { line_key: 'b', item_id: n, qty: '1' }], '20000');
    expect([r.statusCode, r.json().error.details.code]).toEqual([400, 'PRICE_MISSING']);
  });
  it('dòng lên hoá đơn chỉ khi vừa Gửi lên thuế vừa Khai thuế; bỏ một trong hai thì vẫn thu tiền nhưng không lên hoá đơn', async () => {
    const co = await hang('CO', 'Có đủ', { gia: '1000' }), kk = await hang('KK', 'Không khai', { gia: '1000', them: { khai_thue: false } }), kg = await hang('KG', 'Không gửi', { gia: '1000', them: { gui_thue: false } });
    const s = await k.ok(ban([co, kk, kg].map((item_id, i) => ({ line_key: String(i), item_id, qty: '1' })), '3000'));
    expect([s.totals.total, s.lines.map((l: Row) => l.send_tax), s.z_code]).toEqual(['3000', [true, false, false], '']);
  });
});

// [2026-12-28 01:24 AM Johnny Chu - Chu Hoàng Anh] L3-QUET-MAY-CHU
describe('L3-QUET-MAY-CHU hàng cấm bán và tên ĐVT', () => {
  const xuat = (item_id: string) => k.goi('ql', 'POST', '/kiot/xuat-dieu-chinh', { quay: Q, lines: [{ line_key: 'x', item_id, qty: '1' }] });
  it('mã không được bán: vẫn tìm thấy kèm dấu; báo giá và chốt đơn đều chặn, kể cả là quà; tồn không đổi; vẫn xuất điều chỉnh được dù đã tắt ô cho xuất', async () => {
    const t = await hang('BT', 'Áo bán thường', { gia: '20000' }), v = await hang('VT', 'Túi đựng vật tư', { gia: '1000', them: { khong_ban: true, cho_xuat_dc: false } });
    expect([(await tim('Túi đựng vật tư'))[0]!.not_for_sale, (await tim('Áo bán thường'))[0]!.not_for_sale]).toEqual([true, false]);
    const a = { line_key: 'a', item_id: t, qty: '1' }, b = { line_key: 'b', item_id: v, qty: '1' };
    const r = [await ban([a, b], '21000'), await k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines: [a, { ...b, is_gift: true, manual_reason: 'tặng túi' }], payments: [{ method: 'TM', amount: '20000' }] }), await k.goi('tn', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines: [a, b] })];
    expect(r.map((x) => [x.statusCode, x.json().error.details.code])).toEqual(Array(3).fill([400, 'ITEM_NOT_FOR_SALE']));
    expect(r[0]!.json().error.message).toContain(`VT${k.RUN}`);
    expect((await tim('Áo bán thường'))[0]!.qty_available).toBe('100');
    await k.ok(xuat(v), 201);
    expect((await tim('Túi đựng vật tư'))[0]!.qty_available).toBe('99');
  });
  it('tên ĐVT gửi lên khác hoa thường hoặc thừa khoảng trắng vẫn ra đúng ĐVT, đơn lưu tên của danh mục; tên lạ thì báo', async () => {
    const h = await hang('TDV', 'Sữa đơn vị', { gia: '10000', loc: '110000' }), dong = (unit: string) => ban([{ line_key: 'a', item_id: h, unit, qty: '1' }], '110000');
    expect((await k.ok(dong(' THÙNG '))).lines).toMatchObject([{ unit: 'Thùng', gross: '110000', qty_base: '12' }]);
    expect((await dong('Gói')).json().error.details.code).toBe('UNIT_INVALID');
  });
});
