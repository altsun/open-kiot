// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:52 PM Johnny Chu - Chu Hoàng Anh] L2-Z — bill Z từ lúc khai mã không gửi thuế tới đơn, danh sách, chuyển dòng 0đ sau khi bán; chế độ chặn tặng mã gửi thuế. API thật trên PostgreSQL thử.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_030_000 + (Date.now() % 9000), B = A + 10000;
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', KHO = '', AO = '', QUA = '';
type Row = Record<string, any>;
const dong = (item: string, key: string, them: object = {}) => ({ line_key: key, item_id: item, qty: '1', ...them });
const tang = (item: string, key: string, them: object = {}) => dong(item, key, { is_gift: true, manual_reason: 'Khách quen', ...them });
const ban = (lines: object[], tong = '100000', them: object = {}) => k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines, payments: tong === '0' ? [] : [{ method: 'TM', amount: tong }], ...them });
const loi = async (r: ReturnType<typeof ban>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code]; };
const co = (s: Row) => s.lines.map((l: Row) => [l.line_key, l.send_tax, l.bill_z]);
const xem = (id: string): Promise<Row> => k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${id}`));
const chuyen = (id: string, key: string, ten = 'tn') => k.goi(ten, 'POST', `/kiot/ban-hang/${id}/dong/${key}/bill-z`, {});

beforeAll(async () => {
  k = await khung('kiotbz', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN9'] }, khac: { tenant: B, role: 'kiot_quan_ly' } });
  Q = `BZ${k.RUN}`; KHO = `KZ${k.RUN}`;
  await k.quay(A, Q, KHO, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, KHO, '1000');
  QUA = await k.hang('ql', `QUA${k.RUN}`, KHO, '1000');
  const id = (await pgq('SELECT id::text FROM kiot_hang_ban WHERE tenant_id = $1 AND item_id = $2', [A, QUA]))[0]!.id;
  const r = await k.goi('ql', 'PATCH' as 'PUT', `/kiot/hang-ban/${id}`, { gui_thue: false }); // khai ở màn Thuế suất mặt hàng
  if (r.statusCode !== 200) throw new Error(r.body);
});
afterAll(() => k?.dong());

describe('L2-Z chốt đơn', () => {
  it('quà mã không gửi thuế sang bill Z: đơn, xem đơn và danh sách cùng một mã; vẫn trừ tồn; tổng tiền không đổi', async () => {
    const s = await k.ok(ban([dong(AO, '1'), tang(QUA, '2')]));
    expect([co(s), s.z_code, s.gift_tax_warnings, s.totals.total]).toEqual([[['1', true, false], ['2', false, true]], `${s.sale_no}Z`, [], '100000']);
    const d = await xem(s.sale_id);
    expect([co(d), d.z_code, d.moves.length]).toEqual([co(s), s.z_code, 2]);
    const thuong = await k.ok(ban([dong(AO, '1')]));
    expect([thuong.z_code, (await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang?quay=${Q}&limit=2`))).items.map((x: Row) => x.z_code)]).toEqual(['', ['', s.z_code]]);
  });

  // L3-BILLZ-LUAT-CU — docs/bill-z-va-hang-tang.md:48-63 của OpenPOS mâu thuẫn mã đang chạy (react/src/core/zBill.ts:20-31 chỉ đọc cờ gửi thuế); Kiot theo mã đang chạy
  it('mã đuôi Z còn gửi thuế thì ở bill chính, mã không đuôi Z mà không gửi thuế thì sang bill Z; bill Z luôn đi kèm bill chính cùng đơn', async () => {
    const duoiZ = await k.hang('ql', `HOP${k.RUN}Z`, KHO, '10');
    const s = await k.ok(ban([dong(AO, '1'), tang(duoiZ, '2'), tang(QUA, '3')]));
    expect([co(s), s.z_code]).toEqual([[['1', true, false], ['2', true, false], ['3', false, true]], `${s.sale_no}Z`]);
    expect((await k.ok(ban([dong(duoiZ, '1'), tang(QUA, '2')]))).lines.map((l: Row) => [l.sku, l.bill_z])).toEqual([[`HOP${k.RUN}Z`, false], [`QUA${k.RUN}`, true]]);
    expect(await pgq('SELECT sale_no FROM kiot_sale WHERE tenant_id = $1 AND doc_ref = $2', [A, s.sale_id])).toEqual([{ sale_no: s.sale_no }]);
  });

  it('bán có tiền mã không gửi thuế: nhận, không lên hoá đơn, và cả đơn không tách bill Z', async () => {
    const s = await k.ok(ban([dong(AO, '1'), dong(QUA, '2'), tang(QUA, '3')], '200000'));
    expect([co(s), s.z_code]).toEqual([[['1', true, false], ['2', false, false], ['3', false, false]], '']);
    expect((await xem(s.sale_id)).z_code).toBe('');
  });

  it('thu ngân đưa quà mã gửi thuế sang bill Z; không đưa được dòng thu tiền; đơn chỉ có quà Z thì từ chối, không ghi gì', async () => {
    const s = await k.ok(ban([dong(AO, '1'), tang(AO, '2', { bill_z: true })]));
    expect([co(s), s.gift_tax_warnings]).toEqual([[['1', true, false], ['2', false, true]], []]);
    const n = async () => (await pgq('SELECT count(*)::int AS n FROM kiot_sale WHERE tenant_id = $1', [A]))[0]!.n, n0 = await n();
    expect(await loi(ban([dong(AO, '1', { bill_z: true })]))).toEqual([400, 'BILLZ_ONLY_GIFT']);
    expect(await loi(ban([tang(QUA, '1')], '0'))).toEqual([400, 'BELOW_MIN_TOTAL']); // P5-TT: đơn 0đ dừng ở mức tối thiểu trước
    const toiThieu = (min_total: number) => k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/don-toi-thieu', { min_total }));
    await toiThieu(0);
    expect(await loi(ban([tang(QUA, '1')], '0'))).toEqual([400, 'BILLZ_NEED_MAIN']);
    await toiThieu(1000);
    expect(await n()).toBe(n0);
  });

  it('tặng mã còn gửi thuế: mặc định báo và vẫn bán; cửa hàng bật chặn thì không chốt được, báo giá vẫn xem được', async () => {
    const lines = [dong(AO, '1'), tang(AO, '2')], bao = [{ sku: `AO${k.RUN}`, name: `Hàng AO${k.RUN}`, qty: '1' }];
    expect((await k.ok(ban(lines))).gift_tax_warnings).toEqual(bao);
    const dat = (gift_tax_block: boolean) => k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { gift_tax_block, reason: 'thử quà gửi thuế' }));
    expect(await dat(true)).toMatchObject({ gift_tax_block: true, sell_on_credit: false });
    expect(await loi(ban(lines))).toEqual([400, 'GIFT_TAX_SKU']);
    expect((await k.ok(k.goi('ql', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines }))).gift_tax_warnings).toEqual(bao);
    await k.ok(ban([dong(AO, '1'), tang(QUA, '2')]));
    await dat(false);
  });
});

describe('L2-Z chuyển sang bill Z sau khi bán', () => {
  it('dòng quà 0đ chuyển được, gọi lại không đổi gì; tiền và tồn giữ nguyên; danh sách hiện mã bill Z', async () => {
    const s = await k.ok(ban([dong(AO, '1'), tang(AO, '2')])), truoc = await xem(s.sale_id);
    const r = await k.ok(chuyen(s.sale_id, '2'));
    expect([co(r), r.z_code, r.gift_tax_warnings]).toEqual([[['1', true, false], ['2', false, true]], `${s.sale_no}Z`, []]);
    expect([r.totals, r.moves, r.version]).toEqual([truoc.totals, truoc.moves, truoc.version]);
    expect(await k.ok(chuyen(s.sale_id, '2'))).toEqual(r);
    expect((await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang?quay=${Q}&limit=1`))).items[0].z_code).toBe(r.z_code);
    expect(await pgq('SELECT line_key, created_by FROM kiot_sale_chuyen_z WHERE tenant_id = $1 AND sale_id = (SELECT id FROM kiot_sale WHERE doc_ref = $2)', [A, s.sale_id])).toEqual([{ line_key: '2', created_by: 'user:tn' }]);
  });

  it('từ chối: dòng đã thu tiền, dòng không có, đơn đang chờ tiền, đơn đã huỷ, chi nhánh khác, cửa hàng khác', async () => {
    const s = await k.ok(ban([dong(AO, '1'), tang(AO, '2')]));
    expect(await loi(chuyen(s.sale_id, '1'))).toEqual([409, 'BILLZ_ONLY_FREE']);
    expect((await chuyen(s.sale_id, '9')).statusCode).toBe(404);
    expect((await chuyen(s.sale_id, '2', 'tn2')).statusCode).toBe(403);
    expect((await chuyen(s.sale_id, '2', 'khac')).statusCode).toBe(404);
    const cho = await k.ok(ban([dong(AO, '1'), tang(AO, '2')], '100000', { payments: [{ method: 'QR', amount: '100000' }], qr_wait: true }));
    expect(await loi(chuyen(cho.sale_id, '2'))).toEqual([409, 'SALE_NOT_COMPLETED']);
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${cho.sale_id}/huy`, {}));
    expect(await loi(chuyen(cho.sale_id, '2'))).toEqual([409, 'SALE_NOT_COMPLETED']);
    expect((await xem(s.sale_id)).z_code).toBe('');
  });
});
