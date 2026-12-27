// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:05 PM Johnny Chu - Chu Hoàng Anh] L2-HUY — đơn chờ tiền chuyển khoản QR và huỷ đơn chờ, HTTP thật trên PostgreSQL: tiền, tồn, két, sổ quỹ, nợ, đổi hàng, phiếu trả, ca đã chốt, quyền thu ngân (G25), sự kiện cho Kế toán.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 970000 + (Date.now() % 9000) * 2, B = A + 1;
let k: Awaited<ReturnType<typeof khung>>;
let QUAY = '', QUAY2 = '', KHO = '', ITEM = '', caId = '';
type Don = { sale_id: string; sale_no: string } & Record<string, unknown>;
const TMQR = [{ method: 'TM', amount: '30000' }, { method: 'QR', amount: '70000' }];
const ban = (payments: object[], o: object = {}, quay = QUAY) => k.goi('tn', 'POST', '/kiot/ban-hang', { quay, lines: [{ line_key: '1', item_id: ITEM, qty: '1' }], payments, qr_wait: true, ...o });
const cho = async (payments: object[] = TMQR, o: object = {}, quay = QUAY): Promise<Don> => k.ok(ban(payments, o, quay));
const viec = (ten: string, d: Don, v: 'huy' | 'qr/xac-nhan' | 'qr/bao-co' | 'qr/gia-han', body: object = {}, idem?: string) => k.goi(ten, 'POST', `/kiot/ban-hang/${d.sale_id}/${v}`, body, idem);
const huy = (d: Don, body: object = {}, idem?: string) => viec('ql', d, 'huy', body, idem);
const xem = (d: Don) => k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${d.sale_id}`));
const ca = () => k.ok(k.goi('tn', 'GET', `/kiot/ca?quay=${QUAY}`));
const quy = async () => (await k.ok(k.goi('ql', 'GET', '/kiot/quy?chi_nhanh=CN1'))).balance;
const ton = async () => Number((await pgq('SELECT qty_base::text AS q FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2 AND kho = $3', [A, ITEM, KHO]))[0]!.q);
const suKien = (d: Don) => pgq('SELECT type, data FROM event_outbox WHERE subject = $1 ORDER BY id', [d.sale_id]);
const loi = (r: { statusCode: number; body: string }, status: number, code: string) => { expect(r.statusCode, r.body).toBe(status); expect(r.body).toContain(code); };

beforeAll(async () => {
  const them = ['kiot:cau-hinh-sua'];
  k = await khung('kiotct', { ql: { tenant: A, role: 'kiot_quan_ly', them }, tn: { tenant: A, role: 'kiot_thu_ngan' }, cong: { tenant: A, role: 'kiot_thu_ngan', bo: ['kiot:ban-hang-lap'], them: ['kiot:qr-bao-co'] },
    ql2: { tenant: A, role: 'kiot_quan_ly', branchScope: ['CN2'] }, qlb: { tenant: B, role: 'kiot_quan_ly', them } });
  KHO = `CT${k.RUN}`; QUAY = `CA${k.RUN}`; QUAY2 = `CB${k.RUN}`;
  await k.quay(A, QUAY, KHO, 'CN1'); await k.quay(A, QUAY2, KHO, 'CN1');
  ITEM = await k.hang('ql', `CHO${k.RUN}`, KHO, '100');
  await quy(); // mở sổ quỹ
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, reason: 'thử đơn chờ có nợ' }));
  caId = (await k.ok(k.goi('tn', 'POST', '/kiot/ca/mo', { quay: QUAY, opening_cash: '1000000' }))).ca_id;
});
afterAll(() => k?.dong());

describe('L2-HUY đơn chờ tiền QR', () => {
  it('bán chờ QR: đơn chờ, hàng đã trừ kho, phần QR chưa ghi thu, ca chưa tính, bản chứng từ đánh dấu khoản chờ', async () => {
    const t0 = await ton(), d = await cho();
    expect(d).toMatchObject({ sale_status: 'awaiting_payment', payment_status: 'partially_paid', paid_total: '30000', payments: [{ method: 'TM', amount: '30000' }], qr: { amount: '70000', status: 'waiting', paid_at: null } });
    const con = Date.parse((d.qr as { expires_at: string }).expires_at) - Date.now();
    expect(con).toBeGreaterThan(290_000); expect(con).toBeLessThanOrEqual(300_000);
    expect(await ton()).toBe(t0 - 1);
    expect(await xem(d)).toMatchObject({ sale_status: 'awaiting_payment', paid_total: '30000', qr: { status: 'waiting' }, void_reason: '' });
    expect(await ca()).toMatchObject({ order_count: 0, cash_sales: '0', expected_cash: '1000000', blockers: [{ kind: 'awaiting_payment', ref: d.sale_no }] });
    const v = (await pgq('SELECT to_jsonb(v)::text AS p FROM document_versions v WHERE tenant_id = $1 AND doc_ref = $2', [A, d.sale_id]))[0]!.p as string;
    expect(v).toContain('awaiting');
    const id = `kiot:${d.sale_id.split(':')[1]}:2`;
    expect((await suKien(d))[0]).toMatchObject({ type: 'kiot.sale.confirmed', data: { ledger: 'post', awaiting: { method: 'QR', amount: '70000', collection_id: id } } });

    // thu ngân thấy tiền, bấm xác nhận: dòng thu mang đúng mã đã báo lúc bán
    loi(await viec('tn', d, 'qr/xac-nhan', { amount: '60000' }), 400, 'PAYMENT_MISMATCH');
    const ok = await k.ok(viec('tn', d, 'qr/xac-nhan', { amount: '70000', payment_ref: 'TTCK-1', note: 'Đã thấy tiền' }));
    expect(ok).toMatchObject({ sale_status: 'confirmed', payment_status: 'paid', paid_total: '100000', version: 2, payments: [{ method: 'TM', amount: '30000' }, { method: 'QR', amount: '70000' }], qr: { status: 'paid', source: 'manual', payment_ref: 'TTCK-1' } });
    expect(await pgq('SELECT collection_id, amount::text AS a FROM kiot_sale_payment p JOIN kiot_sale s ON s.id = p.sale_id WHERE s.doc_ref = $1 AND method_code = $2', [d.sale_id, 'QR'])).toEqual([{ collection_id: id, a: '70000.00' }]);
    expect((await suKien(d))[1]).toMatchObject({ type: 'kiot.sale.transfer-received', data: { method: 'QR', amount: '70000', collection_id: id, source: 'manual', payment_ref: 'TTCK-1', version: 2, ledger: 'post' } });
    expect(await ca()).toMatchObject({ order_count: 1, cash_sales: '30000', expected_cash: '1030000', blockers: [] });
    // báo lần nữa (ngân hàng báo muộn): không ghi thêm, giữ nguồn cũ
    expect(await k.ok(viec('cong', d, 'qr/bao-co', { amount: '70000' }))).toMatchObject({ paid_total: '100000', qr: { source: 'manual' } });
    expect((await suKien(d)).length).toBe(2);
  });

  it('huỷ đơn chờ: hàng về kho, ca và sổ quỹ không còn phần tiền mặt, trả lại khách 30.000; gọi lại không đổi gì', async () => {
    const [t0, q0, c0] = [await ton(), await quy(), await ca()];
    const d = await cho();
    const r = await k.ok(huy(d, { reason: 'Khách không chuyển' }));
    expect(r).toMatchObject({ sale_status: 'voided', void_reason: 'Khách không chuyển', refund_due: '30000', qr: { status: 'cancelled' }, version: 2 });
    expect(r.moves.map((m: { qty_base: string }) => m.qty_base)).toEqual(['-1', '1']);
    expect([await ton(), await quy(), await ca()]).toEqual([t0, q0, c0]);
    expect((await suKien(d)).map((e) => e.type)).toEqual(['kiot.sale.confirmed', 'kiot.sale.voided']);
    expect((await suKien(d))[1]!.data).toMatchObject({ doc_ref: d.sale_id, reason: 'Khách không chuyển', refund_due: '30000', version: 2, ledger: 'post' });
    expect(await k.ok(huy(d))).toMatchObject({ sale_status: 'voided', void_reason: 'Khách không chuyển' });
    expect(await ton()).toBe(t0);
    expect((await suKien(d)).length).toBe(2);
    // tiền về sau khi huỷ: không nhận; không gia hạn, không trả hàng
    for (const x of [await viec('cong', d, 'qr/bao-co', { amount: '70000' }), await viec('tn', d, 'qr/xac-nhan', { amount: '70000' }), await viec('tn', d, 'qr/gia-han')]) loi(x, 409, 'SALE_VOIDED');
    loi(await k.goi('ql', 'POST', '/kiot/tra-hang', { quay: QUAY, sale_no: d.sale_no, reason: 'Khách trả', refund_method: 'TM', lines: [{ line_key: '1', qty: '1' }] }), 409, 'SALE_NOT_RETURNABLE');
  });

  it('đơn đã thu xong, đơn đã có phiếu trả: 409 CANCEL_COMPLETED, tồn và tiền giữ nguyên; đơn chờ thì chưa trả hàng được', async () => {
    const xong = await k.ban('tn', QUAY, ITEM, [{ method: 'TM', amount: '200000' }], '2') as Don;
    const tra = (d: Don) => k.goi('ql', 'POST', '/kiot/tra-hang', { quay: QUAY, sale_no: d.sale_no, reason: 'Khách trả', refund_method: 'TM', lines: [{ line_key: '1', qty: '1' }] });
    const t0 = await ton();
    loi(await huy(xong), 409, 'CANCEL_COMPLETED');
    expect((await tra(xong)).statusCode).toBe(201);
    loi(await huy(xong), 409, 'CANCEL_COMPLETED');
    expect(await ton()).toBe(t0 + 1);
    expect(await xem(xong)).toMatchObject({ sale_status: 'partially_returned', paid_total: '200000' });
    const d = await cho();
    loi(await tra(d), 409, 'SALE_NOT_RETURNABLE');
    await k.ok(huy(d));
  });

  it('đơn chờ có ghi nợ: huỷ thì ca không còn phần nợ; tiền về thì đơn vẫn còn nợ', async () => {
    const o = { debt: '40000', partner_name: 'Chị Lan', partner_phone: '0909000001' }, p = [{ method: 'QR', amount: '60000' }], no0 = (await ca()).debt_sales;
    const d = await cho(p, o);
    expect(d).toMatchObject({ payment_status: 'unpaid', paid_total: '0', debt: '40000' });
    expect(await k.ok(huy(d))).toMatchObject({ refund_due: '0' });
    expect((await ca()).debt_sales).toBe(no0);
    const d2 = await cho(p, o);
    expect(await k.ok(viec('tn', d2, 'qr/xac-nhan', { amount: '60000' }))).toMatchObject({ payment_status: 'partially_paid', paid_total: '60000', debt: '40000' });
    expect(Number((await ca()).debt_sales) - Number(no0)).toBe(40000);
  });

  it('đổi hàng không để đơn chờ (huỷ sẽ mất tiền đối trừ): 400, cả phiếu trả cũng không ghi; không có phần QR thì không chờ được', async () => {
    const goc = await k.ban('tn', QUAY, ITEM, [{ method: 'TM', amount: '100000' }]) as Don;
    const dem = async () => (await pgq('SELECT (SELECT count(*) FROM kiot_return WHERE tenant_id = $1)::int AS tra, (SELECT count(*) FROM kiot_sale WHERE tenant_id = $1)::int AS don', [A]))[0];
    const truoc = await dem();
    loi(await k.goi('ql', 'POST', '/kiot/doi-hang', { quay: QUAY, return: { sale_no: goc.sale_no, reason: 'Đổi', lines: [{ line_key: '1', qty: '1' }] },
      order: { lines: [{ line_key: '1', item_id: ITEM, qty: '2' }], payments: TMQR, qr_wait: true } }), 400, 'EXCHANGE_NO_QR_WAIT');
    loi(await ban([{ method: 'TM', amount: '100000' }]), 400, 'QR_WAIT_NO_PART');
    expect(await dem()).toEqual(truoc);
  });

  it('G25: thu ngân không huỷ được đơn; chỉ khoá cổng thanh toán báo có được; chi nhánh khác, cửa hàng khác không đụng được', async () => {
    const d = await cho();
    for (const [ten, v, ma] of [['tn', 'huy', 403], ['cong', 'huy', 403], ['tn', 'qr/bao-co', 403], ['cong', 'qr/xac-nhan', 403], ['ql2', 'huy', 403], ['qlb', 'huy', 404], ['qlb', 'qr/xac-nhan', 404]] as const) {
      expect((await viec(ten, d, v, v === 'huy' ? {} : { amount: '70000' })).statusCode, `${ten} ${v}`).toBe(ma);
    }
    expect((await xem(d)).sale_status).toBe('awaiting_payment');
    await k.ok(huy(d));
  });

  it('sau ngày bán: không gia hạn, không bấm tay; ngân hàng báo có vẫn nhận; huỷ vẫn được', async () => {
    const d = await cho(), d2 = await cho(), d3 = await cho();
    const cu = (await xem(d3)).qr.expires_at;
    expect(Date.parse((await k.ok(viec('tn', d3, 'qr/gia-han'))).qr.expires_at)).toBeGreaterThan(Date.parse(cu));
    await k.ok(huy(d3));
    await pgq('UPDATE kiot_sale SET business_date = $1 WHERE doc_ref = ANY($2)', [day(-1), [d.sale_id, d2.sale_id]]);
    loi(await viec('tn', d, 'qr/gia-han'), 409, 'QR_EXPIRED');
    loi(await viec('tn', d, 'qr/xac-nhan', { amount: '70000' }), 409, 'QR_EXPIRED');
    expect(await k.ok(viec('cong', d, 'qr/bao-co', { amount: '70000', paid_at: '2026-12-27T01:02:03+07:00' }))).toMatchObject({ sale_status: 'confirmed', qr: { source: 'bank', paid_at: '2026-12-26T18:02:03.000Z' } });
    expect(await k.ok(huy(d2))).toMatchObject({ sale_status: 'voided', void_reason: 'Huỷ đơn chờ thanh toán từ máy bán' });
  });

  it('lọc danh sách đơn: hoàn tất / chờ QR / đã huỷ', async () => {
    const d = await cho();
    const loc = async (s: string) => (await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang?quay=${QUAY}&status=${s}`))).items as { sale_no: string; sale_status: string }[];
    expect((await loc('awaiting_payment')).map((x) => x.sale_no)).toEqual([d.sale_no]);
    expect(new Set((await loc('cancelled')).map((x) => x.sale_status))).toEqual(new Set(['voided']));
    expect((await loc('completed')).some((x) => x.sale_status === 'awaiting_payment' || x.sale_status === 'voided')).toBe(false);
    await k.ok(huy(d));
  });

  it('huỷ và nhận tiền đến cùng lúc: mỗi đơn chỉ một việc được làm, tồn và tiền khớp trạng thái', async () => {
    const t0 = await ton(), ds: Don[] = [];
    for (let i = 0; i < 10; i++) ds.push(await cho([{ method: 'QR', amount: '100000' }], {}, QUAY2));
    await Promise.all(ds.flatMap((d) => [huy(d), viec('tn', d, 'qr/xac-nhan', { amount: '100000' }), huy(d), viec('cong', d, 'qr/bao-co', { amount: '100000' })]));
    const rows = await pgq(`SELECT sale_status, paid_total::text AS thu, (SELECT count(*)::int FROM kiot_sale_payment p WHERE p.sale_id = s.id) AS khoan,
      (SELECT count(*)::int FROM event_outbox e WHERE e.subject = s.doc_ref AND e.type <> 'kiot.sale.confirmed') AS sk, (SELECT sum(qty_base)::text FROM kiot_stock_move m WHERE m.source_doc_ref = s.doc_ref) AS kho
      FROM kiot_sale s WHERE doc_ref = ANY($1)`, [ds.map((d) => d.sale_id)]);
    for (const r of rows) expect(r).toEqual(r.sale_status === 'voided' ? { sale_status: 'voided', thu: '0.00', khoan: 0, sk: 1, kho: '0.0000' } : { sale_status: 'confirmed', thu: '100000.00', khoan: 1, sk: 1, kho: '-1.0000' });
    expect(await ton()).toBe(t0 - rows.filter((r) => r.sale_status === 'confirmed').length);
  });

  it('chốt ca khi còn đơn chờ: bị chặn; chốt bất chấp phải ghi lý do; huỷ đơn sau khi ca đã chốt không sửa biên bản', async () => {
    const d = await cho(), chot = (o: object) => k.goi('tn', 'POST', '/kiot/ca/chot', { ca_id: caId, counted_cash: '1000000', ...o });
    loi(await chot({}), 409, 'SHIFT_BLOCKED');
    loi(await chot({ force: true }), 400, 'SHIFT_BLOCKED');
    const bb = await k.ok(chot({ force: true, note: 'Khách hẹn mai chuyển' }));
    expect(bb).toMatchObject({ forced: true, note: 'Khách hẹn mai chuyển', blockers: [{ ref: d.sale_no }] });
    const luu = async () => (await pgq('SELECT report, expected_cash::text AS e FROM kiot_ca WHERE id = $1', [caId]))[0];
    const truoc = await luu(), t0 = await ton(), q0 = Number(await quy());
    expect(await k.ok(huy(d))).toMatchObject({ sale_status: 'voided', refund_due: '30000' });
    expect(await luu()).toEqual(truoc);
    expect([await ton(), Number(await quy())]).toEqual([t0 + 1, q0 - 30000]);
  });

  it('CSDL: đơn chờ phải có phần QR chờ; tổng phải khớp; huỷ hai lần không thêm chuyển động kho', async () => {
    const d = await cho([{ method: 'QR', amount: '100000' }], {}, QUAY2);
    for (const s of ["sale_status = 'confirmed'", "qr_status = 'paid'", 'paid_total = 100000', 'qr_total = 0'])
      await expect(pgq(`UPDATE kiot_sale SET ${s} WHERE doc_ref = $1`, [d.sale_id])).rejects.toThrow(/kiot_sale_(thu_no|cho_qr)/);
    await k.ok(huy(d));
    await expect(pgq(`INSERT INTO kiot_stock_move (tenant_id, item_id, kho, qty_base, reason, source_doc_ref, source_line_key, created_by)
      SELECT tenant_id, item_id, kho, qty_base, reason, source_doc_ref, source_line_key, 'x' FROM kiot_stock_move WHERE source_doc_ref = $1 AND reason = 'sale_void'`, [d.sale_id])).rejects.toThrow(/duplicate/);
  });
});
