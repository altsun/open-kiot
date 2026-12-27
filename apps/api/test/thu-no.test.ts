// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:30 PM Johnny Chu - Chu Hoàng Anh] L2-TNO — thu nợ khách tại quầy qua API thật trên PostgreSQL thử: đơn cũ trước, thu một đơn, nhiều hình thức, không thu quá nợ, hai quầy thu cùng lúc, ca, sự kiện cho bên gửi Kế toán.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { khung, pgq } from './quy-khung.js';

const A = 1_110_000 + (Date.now() % 9000), B = A + 10000;
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', Q2 = '', AO = '', s1: Row, s2: Row;
type Row = Record<string, any>;
const BA = '0955000001', NAM = '0955000002';
const no = (phone: string, qty: string, debt: string, tra = '0', ten = 'ql'): Promise<Row> => k.ok(k.goi(ten, 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: AO, qty }],
  payments: tra === '0' ? [] : [{ method: 'TM', amount: tra }], debt, partner_name: phone === BA ? 'Cô Ba' : 'Anh Năm', partner_phone: phone }));
const thu = (body: Row, ten = 'tn', idem?: string) => k.goi(ten, 'POST', '/kiot/thu-no', { quay: Q, partner_code: BA, ...body }, idem);
const xem = (code = BA): Promise<Row> => k.ok(k.goi('tn', 'GET', `/kiot/khach/${code}/no`));
const don = (s: Row): Promise<Row> => k.ok(k.goi('ql', 'GET', `/kiot/ban-hang/${s.sale_id}`));
const conNo = async (code = BA) => (await xem(code)).orders.map((o: Row) => [o.sale_no, o.collected, o.remaining]);
const loi = async (body: Row, status: number, code: string, ten = 'tn') => { const r = await thu(body, ten); expect(r.statusCode, r.body).toBe(status); expect(r.body).toContain(code); };

beforeAll(async () => {
  k = await khung('kiottno', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN1'] }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] }, khac: { tenant: B, role: 'kiot_quan_ly' } });
  Q = `TN${k.RUN}`; Q2 = `TM${k.RUN}`;
  await k.quay(A, Q, `KT${k.RUN}`, 'CN1');
  await k.quay(A, Q2, `KT${k.RUN}`, 'CN2');
  await k.quay(B, Q, `KT${k.RUN}`);
  AO = await k.hang('ql', `AO${k.RUN}`, `KT${k.RUN}`, '1000');
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, reason: 'thử thu nợ' }));
  await k.ok(k.goi('tn', 'POST', '/kiot/ca/mo', { quay: Q, opening_cash: '0' }));
  s1 = await no(BA, '3', '200000', '100000');
  s2 = await no(BA, '5', '500000');
});
afterAll(() => k?.dong());

describe('L2-TNO thu nợ', () => {
  it('khách trả hai hình thức: trừ đơn cũ trước, mỗi hình thức một phiếu; đơn ghi đã thu, còn nợ và lịch sử thu', async () => {
    expect(await xem()).toMatchObject({ partner_name: 'Cô Ba', remaining: '700000', orders: [{ sale_no: s1.sale_no, debt: '200000', collected: '0', remaining: '200000' }, { sale_no: s2.sale_no, remaining: '500000' }] });
    const r = await k.ok(thu({ payments: [{ method: 'TM', amount: '150000' }, { method: 'CK', amount: '250000', reference: 'FT01' }], note: 'trả bớt' }));
    expect(r.receipts.map((x: Row) => [x.method, x.amount, x.allocations.map((a: Row) => [a.sale_no, a.amount])])).toEqual([['TM', '150000', [[s1.sale_no, '150000']]], ['CK', '250000', [[s1.sale_no, '50000'], [s2.sale_no, '200000']]]]);
    expect([r.collected, r.debt.remaining, r.debt.orders.map((o: Row) => [o.sale_no, o.collected, o.remaining])]).toEqual(['400000', '300000', [[s2.sale_no, '200000', '300000']]]);
    const d1 = await don(s1);
    expect(d1).toMatchObject({ debt: '200000', debt_collected: '200000', debt_remaining: '0', paid_total: '100000', payments: [{ method: 'TM', amount: '100000' }] });
    expect(d1.collections).toEqual([{ receipt_no: r.receipts[0].receipt_no, origin_id: expect.any(String), method: 'TM', amount: '150000', reference: '', note: 'trả bớt', quay: Q, created_by_name: 'tn', created_at: expect.any(String) },
      { receipt_no: r.receipts[1].receipt_no, origin_id: expect.any(String), method: 'CK', amount: '50000', reference: 'FT01', note: 'trả bớt', quay: Q, created_by_name: 'tn', created_at: expect.any(String) }]);
    const l = await k.ok(k.goi('ql', 'GET', `/kiot/ban-hang?quay=${Q}&q=${s2.sale_no}`));
    expect(l.items[0]).toMatchObject({ debt: '500000', debt_collected: '200000', debt_remaining: '300000' });
    const lich = await k.ok(k.goi('tn', 'GET', `/kiot/khach/${BA}/don`));
    expect(lich.items.map((o: Row) => [o.sale_no, o.debt, o.debt_remaining])).toEqual([[s2.sale_no, '500000', '300000'], [s1.sale_no, '200000', '0']]);
  });

  it('sự kiện cho bên gửi Kế toán: từng phiếu có mã khoản thu riêng và phần chia về đơn', async () => {
    const e = await pgq("SELECT data FROM event_outbox WHERE tenant_id = $1 AND type = 'kiot.debt.collected' ORDER BY id", [A]);
    const d = e.map((x) => x.data as Row);
    expect(d.map((x) => [x.method, x.amount, x.partner_code, x.quay, x.version, x.ledger, x.allocations.map((a: Row) => [a.sale_id, a.amount])])).toEqual([
      ['TM', '150000', BA, Q, 1, expect.any(String), [[s1.sale_id, '150000']]], ['CK', '250000', BA, Q, 1, expect.any(String), [[s1.sale_id, '50000'], [s2.sale_id, '200000']]]]);
    expect(new Set(d.map((x) => x.collection_id)).size).toBe(2);
  });

  it('ca: tiền mặt thu nợ cộng vào két phải có, không tính là doanh thu; chuyển khoản hiện riêng', async () => {
    const c = await k.ok(k.goi('tn', 'GET', `/kiot/ca?quay=${Q}`));
    expect(c).toMatchObject({ total: '800000', cash_sales: '100000', by_payment: [{ method: 'TM', amount: '100000' }], debt_sales: '700000', debt_collected: [{ method: 'CK', amount: '250000' }, { method: 'TM', amount: '150000' }], cash_debt_collected: '150000', expected_cash: '250000' });
  });

  it('thu đúng một đơn dù khách còn đơn cũ hơn; quá phần còn nợ của đơn hay của khách thì từ chối, không ghi gì', async () => {
    const s3 = await no(BA, '1', '100000');
    await loi({ sale_id: s3.sale_id, payments: [{ method: 'POS', amount: '100001' }] }, 400, 'DEBT_OVER');
    await loi({ payments: [{ method: 'TM', amount: '300000' }, { method: 'POS', amount: '100001' }] }, 400, 'DEBT_OVER');
    await loi({ sale_id: s1.sale_id, payments: [{ method: 'TM', amount: '1' }] }, 400, 'DEBT_NONE');
    expect(await conNo()).toEqual([[s2.sale_no, '200000', '300000'], [s3.sale_no, '0', '100000']]);
    await k.ok(thu({ sale_id: s3.sale_id, payments: [{ method: 'POS', amount: '100000' }] }));
    expect(await conNo()).toEqual([[s2.sale_no, '200000', '300000']]);
  });

  it('gửi lại cùng khoá không thu hai lần; hai quầy thu hết cùng lúc chỉ một phiếu được ghi', async () => {
    const s = await no(NAM, '2', '200000');
    const mot = () => thu({ partner_code: NAM, payments: [{ method: 'TM', amount: '50000' }] }, 'tn', `kiottno-lai-${k.RUN}`);
    const [a, b] = [await k.ok(mot()), await k.ok(mot())];
    expect(b.receipts).toEqual(a.receipts);
    expect(await conNo(NAM)).toEqual([[s.sale_no, '50000', '150000']]);
    const cung = await Promise.all([thu({ partner_code: NAM, payments: [{ method: 'TM', amount: '150000' }] }), thu({ partner_code: NAM, payments: [{ method: 'CK', amount: '150000' }] }, 'ql')]);
    expect(cung.map((r) => r.statusCode).sort()).toEqual([200, 400]);
    expect((await pgq('SELECT sum(amount)::int AS n FROM kiot_debt_receipt WHERE tenant_id = $1 AND partner_code = $2', [A, NAM]))[0]!.n).toBe(200000);
    await loi({ partner_code: NAM, payments: [{ method: 'TM', amount: '1' }] }, 400, 'DEBT_NONE');
  });

  it('từ chối: QR, voucher, trùng hình thức, số lẻ, số 0, khách lẻ, khách lạ, đơn của khách khác, quầy chi nhánh khác, cửa hàng khác', async () => {
    for (const p of [[{ method: 'QR', amount: '1000' }], [{ method: 'VOUCHER', amount: '1000' }], [{ method: 'TM', amount: '1000' }, { method: 'TM', amount: '1000' }]]) await loi({ payments: p }, 400, 'PAYMENT_METHOD');
    await loi({ payments: [{ method: 'TM', amount: '0' }] }, 400, 'PAYMENT_AMOUNT');
    await loi({ payments: [{ method: 'TM', amount: '10.5' }] }, 400, 'VALIDATION_ERROR');
    const tien = { payments: [{ method: 'TM', amount: '1000' }] };
    await loi({ ...tien, partner_code: 'KHACH-LE' }, 404, 'NOT_FOUND');
    await loi({ ...tien, partner_code: '0955999999' }, 404, 'NOT_FOUND');
    const s = await no(NAM, '1', '100000');
    await loi({ ...tien, sale_id: s.sale_id }, 400, 'DEBT_NONE');
    expect((await thu(tien, 'tn2')).statusCode).toBe(403);
    await loi(tien, 404, 'NOT_FOUND', 'khac');
    expect(await conNo()).toEqual([[s2.sale_no, '200000', '300000']]);
  });

  it('đơn nợ kèm QR chưa về thì chưa thu nợ được; huỷ đơn thì hết nợ; phiếu thu đã ghi không sửa xoá được', async () => {
    const s = await k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: AO, qty: '2' }], payments: [{ method: 'QR', amount: '50000' }], qr_wait: true, debt: '150000', partner_name: 'Cô Ba', partner_phone: BA }));
    const truoc = [[s2.sale_no, '200000', '300000']];
    expect(await conNo()).toEqual(truoc);
    await loi({ sale_id: s.sale_id, payments: [{ method: 'TM', amount: '1000' }] }, 400, 'DEBT_NONE');
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${s.sale_id}/huy`, {}));
    expect(await don(s)).toMatchObject({ debt: '150000', debt_collected: '0', debt_remaining: '0' });
    expect(await conNo()).toEqual(truoc);
    await expect(pgq('DELETE FROM kiot_debt_receipt WHERE tenant_id = $1', [A])).rejects.toThrow(/chỉ thêm/);
    await expect(pgq('UPDATE kiot_debt_allocation SET amount = 1 WHERE tenant_id = $1', [A])).rejects.toThrow(/chỉ thêm/);
  });

  it('đơn đang bị lần thu khác giữ thì chờ, thấy phần vừa thu rồi mới tính', async () => {
    const TAM = '0955000008', s = await no(TAM, '1', '100000');
    const c = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
    await c.connect();
    try {
      await c.query('BEGIN');
      const id = (await c.query('SELECT id, quay_id FROM kiot_sale WHERE doc_ref = $1 FOR UPDATE', [s.sale_id])).rows[0];
      const ma = String(s.sale_id).split(':')[1]!;
      const r = (await c.query(`INSERT INTO kiot_debt_receipt (tenant_id, doc_ref, receipt_no, collection_id, quay_id, business_date, partner_code, partner_name, method_code, amount, created_by)
        VALUES ($1, 'kiot.debt_receipt:' || $2, 'TN-GIU-' || $2, 'giu:' || $2, $3, CURRENT_DATE, $4, 'x', 'CK', 100000, 'test') RETURNING id`, [A, ma, id.quay_id, TAM])).rows[0].id;
      await c.query('INSERT INTO kiot_debt_allocation (tenant_id, receipt_id, sale_id, amount) VALUES ($1, $2, $3, 100000)', [A, r, id.id]);
      const cho = thu({ partner_code: TAM, payments: [{ method: 'TM', amount: '100000' }] });
      await new Promise((r2) => setTimeout(r2, 400));
      await c.query('COMMIT');
      const x = await cho;
      expect([x.statusCode, x.body]).toEqual([400, expect.stringContaining('DEBT_NONE')]);
    } finally { await c.end(); }
  });

  it('ca chỉ tính phiếu thu ở quầy đó, từ lúc mở ca; quầy đã gán người thì người khác không thu được', async () => {
    const Q3 = `TP${k.RUN}`, CHIN = '0955000009', ca = (q: string): Promise<Row> => k.ok(k.goi('tn', 'GET', `/kiot/ca?quay=${q}`));
    await k.quay(A, Q3, `KT${k.RUN}`, 'CN1');
    await no(CHIN, '1', '100000');
    const truoc = await ca(Q);
    await k.ok(thu({ quay: Q3, partner_code: CHIN, payments: [{ method: 'TM', amount: '30000' }] }));
    expect((await ca(Q)).cash_debt_collected).toBe(truoc.cash_debt_collected);
    expect(await k.ok(k.goi('tn', 'POST', '/kiot/ca/mo', { quay: Q3, opening_cash: '0' }))).toMatchObject({ debt_collected: [], cash_debt_collected: '0', expected_cash: '0' });
    await k.ok(thu({ quay: Q3, partner_code: CHIN, payments: [{ method: 'TM', amount: '20000' }] }));
    expect(await ca(Q3)).toMatchObject({ debt_collected: [{ method: 'TM', amount: '20000' }], expected_cash: '20000' });
    await pgq("INSERT INTO kiot_quay_nguoi (tenant_id, quay, nguoi, created_by) VALUES ($1, $2, 'user:nguoi-khac', 'test')", [A, Q3]);
    expect((await thu({ quay: Q3, partner_code: CHIN, payments: [{ method: 'TM', amount: '1000' }] })).statusCode).toBe(403);
  });
});
