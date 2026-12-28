// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 02:07 AM Johnny Chu - Chu Hoàng Anh] L1-SO-LE — bán số lượng lẻ qua API thật: công tắc cửa hàng, cờ theo ĐVT, đơn cũ vẫn làm tiếp được sau khi tắt, gửi lại cùng khoá ra kết quả cũ.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_490_000 + (Date.now() % 9000), B = A + 10000;
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', RAU = '', KHAN = '', sRAU = '';
type Row = Record<string, any>;
const P = '/kiot/cai-dat/ban-so-le', KHACH = { partner_name: 'Chị Hoa', partner_phone: '0909000123' };
const doi = (body: object, ten = 'ql') => k.goi(ten, 'PUT', P, body);
const congTac = (on: boolean) => k.ok(doi({ on, reason: 'thử bán số lẻ' }));
const dong = (item: string, qty: string, them: object = {}) => ({ line_key: '1', item_id: item, qty, ...them });
const kg = (qty: string, them: object = {}) => dong(RAU, qty, { unit: 'Kg', ...them });
const gia = (lines: object[], ten = 'tn') => k.goi(ten, 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines });
const ban = (lines: object[], tien: string, them: object = {}, khoa?: string) => k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines, payments: [{ method: 'TM', amount: tien }], ...them }, khoa);
const loi = async (r: ReturnType<typeof gia>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code, x.json().error?.details?.line_key]; };
const ton = async () => (await pgq('SELECT qty_base::float8 AS q FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2', [A, RAU]))[0]!.q as number;

beforeAll(async () => {
  k = await khung('kiotle', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, khac: { tenant: B, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] } });
  Q = `LE${k.RUN}`; sRAU = `RAU${k.RUN}`;
  await k.quay(A, Q, `KL${k.RUN}`, 'CN1');
  RAU = await k.hang('ql', sRAU, `KL${k.RUN}`, '1000', [{ unit: 'Kg', ratio: 10 }]); // 100.000đ / Chai, 1.000.000đ / Kg
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, reason: 'thử ghi nợ' }));
  KHAN = await k.hang('ql', `KHAN${k.RUN}`, `KL${k.RUN}`, '1000');
});
beforeEach(async () => {
  await pgq('DELETE FROM kiot_dvt_so_le WHERE tenant_id = $1', [A]);
  await k.ok(doi({ add: [{ item_id: RAU, unit: 'Kg' }] }));
  await congTac(true);
});
afterAll(() => k?.dong());

describe('L1-SO-LE bán số lượng lẻ', () => {
  it('chỉ khi cửa hàng bật và ĐVT được đánh dấu thì bán lẻ được, tối đa 3 chữ số lẻ; còn lại chỉ số nguyên', async () => {
    expect((await k.ok(k.goi('khac', 'GET', P))).on).toBe(false); // cửa hàng chưa đụng công tắc: mặc định tắt
    await congTac(false);
    expect(await loi(gia([kg('0.3')]))).toEqual([400, 'QTY_WHOLE', '1']);
    await congTac(true);
    const g = await k.ok(gia([kg('0.325')]));
    expect([g.lines[0].qty, g.lines[0].qty_base, g.totals.total]).toEqual(['0.325', '3.25', '325000']);
    expect((await k.ok(gia([kg('0.325', { unit: 'KG' })]))).totals.total).toBe('325000'); // tên ĐVT khác hoa thường vẫn là ĐVT đã đánh dấu
    expect(await loi(gia([kg('0.3255')]))).toEqual([400, 'QTY_DECIMALS', '1']);
    expect(await loi(gia([dong(RAU, '1.5')]))).toEqual([400, 'QTY_WHOLE', '1']); // cùng mặt hàng, ĐVT gốc không đánh dấu
    expect(await loi(gia([dong(KHAN, '1'), dong(KHAN, '0.5', { line_key: 'b' })]))).toEqual([400, 'QTY_WHOLE', 'b']);
    expect((await k.ok(gia([dong(KHAN, '2.000'), kg('1.500', { line_key: 'b' })]))).totals.total).toBe('1700000');
    const truoc = await ton(), s = await k.ok(ban([kg('0.3')], '300000'));
    expect([s.totals.total, truoc - (await ton())]).toEqual(['300000', 3]);
    expect(await loi(ban([kg('0.3'), dong(KHAN, '0.5', { line_key: 'q', is_gift: true, manual_reason: 'tặng khách' })], '300000'))).toEqual([400, 'QTY_WHOLE', 'q']);
  });

  it('màn bán biết ĐVT nào bán lẻ được; tắt công tắc thì không ĐVT nào', async () => {
    const co = async (path: string): Promise<Row> => Object.fromEntries((await k.ok(k.goi('tn', 'GET', path))).items[0].units.map((u: Row) => [u.unit, u.decimal]));
    expect(await co(`/kiot/ban-hang/hang?quay=${Q}&q=${sRAU}`)).toEqual({ Chai: false, Kg: true });
    expect(await co(`/kiot/ban-hang/hang-moi?quay=${Q}&ids=${RAU}`)).toEqual({ Chai: false, Kg: true });
    await congTac(false);
    expect(await co(`/kiot/ban-hang/hang?quay=${Q}&q=${sRAU}`)).toEqual({ Chai: false, Kg: false });
  });

  it('đơn đã có số lẻ vẫn xem để in, trả, đổi, thu nợ được sau khi tắt; đơn mới trong phiếu đổi thì phải số nguyên', async () => {
    const s = await k.ok(ban([kg('2.5')], '1000000', { ...KHACH, debt: '1500000' }));
    await congTac(false);
    expect(await loi(ban([kg('2.5')], '2500000'))).toEqual([400, 'QTY_WHOLE', '1']);
    const xem = await k.ok(k.goi('ql', 'GET', `/kiot/ban-hang/${s.sale_id}`));
    expect([xem.lines[0].qty, xem.totals.total]).toEqual(['2.5', '2500000']);
    await k.ok(k.goi('ql', 'POST', '/kiot/thu-no', { quay: Q, partner_code: xem.partner_code, payments: [{ method: 'TM', amount: '1500000' }], note: 'trả đủ' }));
    expect((await k.ok(k.goi('ql', 'GET', `/kiot/ban-hang/${s.sale_id}`))).debt_remaining).toBe('0');
    const t = await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, reason: 'khách đổi ý', refund_method: 'TM', lines: [{ line_key: '1', qty: '0.5' }] }));
    expect((await k.ok(k.goi('tn', 'GET', `/kiot/tra-hang/phieu/${t.return_no}`))).lines[0].qty).toBe('0.5');
    const doiHang = (lines: object[]) => k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q, return: { sale_no: s.sale_no, reason: 'đổi cỡ', lines: [{ line_key: '1', qty: '1.5' }] }, order: { lines, payments: [{ method: 'TM', amount: '500000' }] } });
    expect(await loi(doiHang([kg('2.000'), kg('0.5', { line_key: 'b' })]))).toEqual([400, 'QTY_WHOLE', 'b']);
    expect((await k.ok(doiHang([kg('2')]))).sale.totals.total).toBe('2000000');
  });

  it('gửi lại cùng khoá sau khi tắt công tắc thì trả kết quả cũ, không báo lỗi, không bán lần hai', async () => {
    const khoa = `le-${k.RUN}-gui-lai`, truoc = await ton(), s = await k.ok(ban([kg('0.7')], '700000', {}, khoa));
    await congTac(false);
    const lai = await k.ok(ban([kg('0.7')], '700000', {}, khoa));
    expect([lai.sale_no, lai.totals.total, truoc - (await ton())]).toEqual([s.sale_no, '700000', 7]);
    expect(await loi(ban([kg('0.7')], '700000', {}, `${khoa}-moi`))).toEqual([400, 'QTY_WHOLE', '1']);
  });

  it('chuyển kho và phiếu xuất điều chỉnh không theo công tắc này', async () => {
    await congTac(false);
    const KHO = `KL${k.RUN}`, KHO2 = `KM${k.RUN}`;
    await k.quay(A, `L2${k.RUN}`, KHO2, 'CN1');
    await k.ok(k.goi('ql', 'POST', '/kiot/chuyen-kho', { from_kho: KHO, to_kho: KHO2, lines: [{ line_key: 'a', item_id: RAU, qty: '1.5' }] }));
  });
});

describe('L1-SO-LE thiết lập', () => {
  it('không gõ gì thì thấy ĐVT đã đánh dấu, gõ mã thì thấy mọi ĐVT; bỏ dấu được; cửa hàng khác không thấy', async () => {
    const xem = async (q = '', ten = 'ql'): Promise<Row> => k.ok(k.goi(ten, 'GET', `${P}?q=${q}`));
    const cot = (r: Row) => r.items.map((x: Row) => [x.sku, x.unit, x.ratio, x.allowed]);
    expect([cot(await xem()), (await xem()).total]).toEqual([[[sRAU, 'Kg', '10', true]], 1]);
    expect(cot(await xem(sRAU))).toEqual([[sRAU, 'Chai', '1', false], [sRAU, 'Kg', '10', true]]);
    expect(await k.ok(doi({ add: [{ item_id: RAU, unit: 'Kg' }, { item_id: RAU, unit: 'Chai' }], remove: [] }))).toEqual({ on: true, added: 1, removed: 0 });
    expect(await k.ok(doi({ remove: [{ item_id: RAU, unit: 'Kg' }, { item_id: RAU, unit: 'Chai' }] }))).toEqual({ on: true, added: 0, removed: 2 });
    expect([(await xem()).total, (await xem('', 'khac')).total, (await xem(sRAU, 'khac')).total]).toEqual([0, 0, 0]);
  });

  it('từ chối: thu ngân đổi, đổi công tắc không ghi lý do, ĐVT hoặc mặt hàng không có', async () => {
    expect((await doi({ on: false, reason: 'thử xem' }, 'tn')).statusCode).toBe(403);
    expect(await loi(doi({ on: false }))).toEqual([400, 'REASON_REQUIRED', undefined]);
    expect(await loi(doi({ add: [{ item_id: RAU, unit: 'Thùng' }] }))).toEqual([400, 'UNIT_UNKNOWN', undefined]);
    expect(await loi(doi({ add: [{ item_id: RAU, unit: 'Kg' }] }, 'khac'))).toEqual([400, 'UNIT_UNKNOWN', undefined]);
    expect((await k.ok(k.goi('ql', 'GET', P))).on).toBe(true);
  });
});
