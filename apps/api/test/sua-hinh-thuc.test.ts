// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:02 PM Johnny Chu - Chu Hoàng Anh] L2-HTT — đổi, chia hình thức của khoản đã thu qua API thật trên PostgreSQL thử: đơn, danh sách, ca và phiếu thu nợ đọc hình thức mới; tổng không đổi; nhật ký; ai sửa được.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_130_000 + (Date.now() % 9000), B = A + 10000;
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', AO = '';
type Row = Record<string, any>;
const ban = (qty: string, payments: Row[], them: Row = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: AO, qty }], payments, ...them }));
const don = (s: Row): Promise<Row> => k.ok(k.goi('ql', 'GET', `/kiot/ban-hang/${s.sale_id}`));
const L = (...x: [string, string][]) => x.map(([method, amount]) => ({ method, amount }));
const sua = (origin_id: string, lines: Row[], ten = 'tn', them: Row = {}) => k.goi(ten, 'POST', '/kiot/khoan-thu/hinh-thuc', { origin_id, lines, ...them });
const ca = (): Promise<Row> => k.ok(k.goi('tn', 'GET', `/kiot/ca?quay=${Q}`));
const ma = async (s: Row, i = 0): Promise<string> => (await don(s)).payments[i].origin_id;
const suKien = async (type: string) => (await pgq('SELECT data FROM event_outbox WHERE tenant_id = $1 AND type = $2 ORDER BY id', [A, type])).map((x) => x.data as Row);

beforeAll(async () => {
  k = await khung('kiothtt', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua', 'kiot:qr-bao-co'] }, tn: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN1'] }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] }, khac: { tenant: B, role: 'kiot_quan_ly' } });
  Q = `HT${k.RUN}`;
  await k.quay(A, Q, `KH${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `KH${k.RUN}`, '1000');
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, reason: 'thử sửa hình thức' }));
  await k.ok(k.goi('tn', 'POST', '/kiot/ca/mo', { quay: Q, opening_cash: '0' }));
});
afterAll(() => k?.dong());

describe('L2-HTT sửa hình thức khoản đã thu', () => {
  let s: Row, goc = '';
  it('đổi tiền mặt sang chuyển khoản: đơn, danh sách, ca theo hình thức mới; tổng đơn không đổi; có nhật ký và sự kiện', async () => {
    s = await ban('3', [{ method: 'TM', amount: '300000', tendered: '500000' }]);
    goc = await ma(s);
    expect((await ca()).expected_cash).toBe('300000');
    expect(await k.ok(sua(goc, L(['CK', '300000']), 'tn', { reason: 'bấm nhầm' }))).toEqual({ doc_ref: s.sale_id, doc_no: s.sale_no, origin_id: goc, changed: true, lines: [{ method: 'CK', amount: '300000', collection_id: goc }] });
    const d = await don(s);
    expect(d).toMatchObject({ paid_total: '300000', totals: s.totals, change: '0', payments: [{ method: 'CK', amount: '300000', tendered: null, collection_id: goc, origin_id: goc }],
      payment_edits: [{ origin_id: goc, before: L(['TM', '300000']), after: L(['CK', '300000']), reason: 'bấm nhầm', created_by_name: 'tn' }] });
    expect(await ca()).toMatchObject({ total: '300000', cash_sales: '0', expected_cash: '0', by_payment: L(['CK', '300000']) });
    expect((await k.ok(k.goi('ql', 'GET', `/kiot/ban-hang?quay=${Q}&q=${s.sale_no}`))).items[0].payments).toEqual(L(['CK', '300000']));
    expect(await suKien('kiot.sale.payment-method-changed')).toEqual([{ doc_ref: s.sale_id, origin_id: goc, before: L(['TM', '300000']), lines: [{ method: 'CK', amount: '300000', collection_id: goc }] }]);
  });

  it('chia thành nhiều hình thức, chia lại lần nữa; mỗi phần một mã khoản thu; gửi bộ y như cũ thì không ghi thêm', async () => {
    await k.ok(sua(goc, L(['CK', '100000'], ['TM', '200000'])));
    expect((await don(s)).payments.map((p: Row) => [p.method, p.amount, p.collection_id])).toEqual([['CK', '100000', goc], ['TM', '200000', `${goc}:s2`]]);
    expect((await ca()).expected_cash).toBe('200000');
    await k.ok(sua(goc, L(['TM', '150000'], ['POS', '50000'], ['VOUCHER', '100000'])));
    expect(await ca()).toMatchObject({ total: '300000', expected_cash: '150000', by_payment: L(['TM', '150000'], ['VOUCHER', '100000'], ['POS', '50000']) });
    expect(await k.ok(sua(goc, L(['TM', '150000'], ['POS', '50000'], ['VOUCHER', '100000'])))).toMatchObject({ changed: false });
    expect((await don(s)).payment_edits).toHaveLength(3);
  });

  it('phiếu thu nợ: đổi và chia được, phần trừ vào từng đơn giữ nguyên số; ca và đơn theo hình thức mới', async () => {
    const no = { partner_name: 'Cô Ba', partner_phone: '0966000001' };
    const n1 = await ban('1', [], { ...no, debt: '100000' }), n2 = await ban('2', [], { ...no, debt: '200000' });
    const r = await k.ok(k.goi('tn', 'POST', '/kiot/thu-no', { quay: Q, partner_code: '0966000001', payments: L(['TM', '250000']) }));
    const cid = (await don(n1)).collections[0].origin_id, truoc = await ca();
    expect(truoc).toMatchObject({ expected_cash: '400000', cash_debt_collected: '250000' });
    await k.ok(sua(cid, L(['CK', '120000'], ['TM', '130000'])));
    expect(await ca()).toMatchObject({ expected_cash: '280000', debt_collected: L(['TM', '130000'], ['CK', '120000']) });
    const [d1, d2] = [await don(n1), await don(n2)];
    expect([d1.debt_collected, d1.collections.map((c: Row) => [c.method, c.amount]), d2.debt_collected, d2.collections.map((c: Row) => [c.method, c.amount])])
      .toEqual(['100000', [['CK', '100000']], '150000', [['CK', '20000'], ['TM', '130000']]]);
    expect(d2.payment_edits).toHaveLength(1);
    expect((await suKien('kiot.debt.payment-method-changed'))[0]).toMatchObject({ doc_ref: r.receipts[0].receipt_id, origin_id: cid, lines: [
      { method: 'CK', amount: '120000', collection_id: cid, allocations: [{ sale_id: n1.sale_id, amount: '100000' }, { sale_id: n2.sale_id, amount: '20000' }] },
      { method: 'TM', amount: '130000', collection_id: `${cid}:s2`, allocations: [{ sale_id: n2.sale_id, amount: '130000' }] }] });
    const x = await sua(cid, L(['QR', '250000']));
    expect([x.statusCode, x.body]).toEqual([400, expect.stringContaining('PAYMENT_METHOD')]);
  });

  it('từ chối: lệch tổng, mã lạ, mã của phần đã chia, chi nhánh khác, người không đứng quầy, cửa hàng khác', async () => {
    const lech = await sua(goc, L(['TM', '299999']));
    expect([lech.statusCode, lech.body]).toEqual([400, expect.stringContaining('PAYMENT_SUM')]);
    const du = L(['TM', '300000']);
    expect([(await sua('khong-co', du)).statusCode, (await sua(`${goc}:s2`, du)).statusCode, (await sua(goc, du, 'tn2')).statusCode, (await sua(goc, du, 'khac')).statusCode]).toEqual([404, 404, 403, 404]);
    await pgq("INSERT INTO kiot_quay_nguoi (tenant_id, quay, nguoi, created_by) VALUES ($1, $2, 'user:nguoi-khac', 'test')", [A, Q]);
    expect((await sua(goc, du)).statusCode).toBe(403);
    await pgq('DELETE FROM kiot_quay_nguoi WHERE tenant_id = $1 AND quay = $2', [A, Q], true);
    expect((await don(s)).payment_edits).toHaveLength(3);
    await expect(pgq('DELETE FROM kiot_payment_fix WHERE tenant_id = $1', [A])).rejects.toThrow(/chỉ thêm/);
  });

  it('QR thu ngân tự xác nhận thì sửa được; ngân hàng báo có hoặc đơn đã huỷ thì không', async () => {
    const cho = () => ban('2', [{ method: 'TM', amount: '50000' }, { method: 'QR', amount: '150000' }], { qr_wait: true, partner_name: 'Anh Tư', partner_phone: '0966000004' });
    const [a, b, c] = [await cho(), await cho(), await cho()], ma2 = async (x: Row) => (await don(x)).payments.map((p: Row) => p.origin_id) as string[];
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${a.sale_id}/qr/xac-nhan`, { amount: '150000' }));
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${b.sale_id}/qr/bao-co`, { amount: '150000' }));
    await k.ok(sua((await ma2(a))[1]!, L(['TM', '150000'])));
    expect((await don(a)).payments.map((p: Row) => p.method)).toEqual(['TM', 'TM']);
    const [tm, qr] = await ma2(b), bao = await sua(qr!, L(['TM', '150000']));
    expect([bao.statusCode, bao.body]).toEqual([409, expect.stringContaining('PAYMENT_BANK_CONFIRMED')]);
    expect((await sua(tm!, L(['CK', '50000']))).statusCode).toBe(200);
    const [tmc] = await ma2(c);
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${c.sale_id}/huy`, {}));
    const huy = await sua(tmc!, L(['CK', '50000']));
    expect([huy.statusCode, huy.body]).toEqual([409, expect.stringContaining('SALE_VOIDED')]);
  });
});
