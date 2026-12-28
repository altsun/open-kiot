// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 08:56 AM Johnny Chu - Chu Hoàng Anh] L3-LECH-KET — chênh lệch két khi chốt ca sang Kế toán (NT-BH-014; số của ca thử lấy ở open-ketoan@e387cf7f4:modules/pos/test/shifts.test.ts:49-70). PostgreSQL và HTTP thật, đầu Kế toán GIẢ.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, deliveryOf, openShops, pump, q, skipWait, type Shop } from './gia-lap/cua-hang.js';

const BASE = 2_300_000 + (Date.now() % 9000) * 2;
let env: Awaited<ReturnType<typeof openShops>>, fake: FakeKetoan, A: Shop, B: Shop;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
const api = (s: Shop, method: 'GET' | 'POST' | 'PUT', path: string, body?: object) => env.req(method, `/api/v1/kiot${path}`, s.key, body);

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiotlk', [BASE, BASE + 1]);
  [A, B] = env.shops as [Shop, Shop];
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  await connect(A.tenant, fake.url, 'kt_ket_00000000');
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); });
beforeEach(() => { fake.reset(); });

const round = async (n = 1, s = A) => { for (let i = 0; i < n; i++) { await pump(s.tenant); await skipWait(s.tenant); await deliver(s.tenant); } };
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
/** Ca đầu 500.000, một đơn tiền mặt 108.000 ⇒ két phải có 608.000. */
async function shift(s: Shop, counted: string, during?: () => Promise<unknown>): Promise<{ id: string; ref: string; report: Record<string, any> }> {
  const open = await api(s, 'POST', '/ca/mo', { quay: s.quay, opening_cash: '500000' });
  expect(open.statusCode, open.body).toBe(201);
  expect((await s.sell()).status).toBe(201);
  await during?.();
  const id = open.json().data.ca_id as string, r = await api(s, 'POST', '/ca/chot', { ca_id: id, counted_cash: counted });
  expect(r.statusCode, r.body).toBe(200);
  return { id, ref: `kiot.shift_cash:${id}`, report: r.json().data };
}
const resend = async (ref: string) => (await api(A, 'POST', '/ke-toan/gui-lai', { doc_refs: [ref] })).json().data.results[0];
const turn = (s: Shop, on: boolean) => api(s, 'PUT', '/ke-toan/lech-ket', { cash_diff_journal: on });

describe('L3-LECH-KET chênh lệch két sang Kế toán (đầu Kế toán giả)', () => {
  it('thiếu két: một phiếu kế toán lý do POS-THIEU-KET, số dương, đối tượng nội bộ của chi nhánh, số phiếu theo quầy; sự kiện tới lặp không thêm phiếu', async () => {
    const c = await shift(A, '598000');
    expect(c.report).toMatchObject({ expected_cash: '608000', difference: '-10000' });
    await round();
    await q(`UPDATE event_deliveries SET status = 'pending', next_at = now() WHERE consumer = 'kiot.accounting-queue' AND event_id IN (SELECT id FROM event_outbox WHERE tenant_id = $1 AND subject = $2)`, [A.tenant, `kiot-ca:${c.id}`]);
    await round(2);
    const mine = (await deliveries(A.tenant)).filter((d) => d.doc_ref === c.ref);
    expect(mine.map((d) => [d.doc_type, d.version, d.status])).toEqual([['manual_journal', 1, 'posted']]);
    const doc = mine[0]!.payload as Record<string, any>, at = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' }).format(new Date(c.report.closed_at));
    expect(doc).toMatchObject({ docType: 'manual_journal', docKey: c.ref, docNo: `CA-${A.quay}-${today().replaceAll('-', '')}-${at.replace(':', '')}`, docDate: today(), branchCode: '00000', sourceSystem: 'kiot', totals: { total: 10000 },
      lines: [{ lineKey: '1', reasonCode: 'POS-THIEU-KET', amount: 10000, partnerCode: 'CN-00000', description: 'Thiếu tiền két 10.000: phải có 608.000, đếm được 598.000' }] });
    expect(doc.description).toContain(`thu ngân quản lý`);
    expect(fake.created.get(`${c.ref}@1`)).toBe(1);
  });

  it('thừa két: lý do POS-THUA-KET; đếm khớp thì không có phiếu', async () => {
    const over = await shift(A, '613000'), even = await shift(A, '608000');
    await round(2);
    expect(((await deliveryOf(A.tenant, over.ref))?.payload as Record<string, any>).lines[0]).toMatchObject({ reasonCode: 'POS-THUA-KET', amount: 5000, description: 'Thừa tiền két 5.000: phải có 608.000, đếm được 613.000' });
    expect([even.report.difference, await deliveryOf(A.tenant, even.ref)]).toEqual(['0', undefined]);
  });

  it('Kế toán chưa khai lý do, hoặc khoá thiếu quyền: ca vẫn chốt, chỉ phiếu này dừng kèm lỗi; sửa xong gửi lại ghi một lần', async () => {
    fake.noReason.add('POS-THIEU-KET');
    const c = await shift(A, '600000');
    await round(2);
    expect(await deliveryOf(A.tenant, c.ref)).toMatchObject({ status: 'accepted_error', message: 'Lý do POS-THIEU-KET chưa khai' });
    fake.noReason.clear();
    expect(await resend(c.ref)).toMatchObject({ result: 'queued' });
    await round();
    expect([(await deliveryOf(A.tenant, c.ref))?.status, fake.created.get(`${c.ref}@1`)]).toEqual(['posted', 1]);

    fake.noRight.add('manual_journal');
    const d = await shift(A, '600000');
    await round(3);
    const last = (await deliveries(A.tenant)).filter((x) => x.doc_type === 'sale').at(-1);
    expect([(await deliveryOf(A.tenant, d.ref))?.code, last?.status]).toEqual(['LEDGER_PERMISSION', 'posted']);
  });

  // [2026-12-28 06:03 PM Johnny Chu - Chu Hoàng Anh] L3-CA-CHUYEN-TIEN
  it('trong ca có phiếu chuyển tiền mặt: két đã trừ nên lệch thật gửi bình thường; biên bản sót phiếu (phiếu cũ chưa ghi quầy) thì vẫn chặn, gửi lại cũng không', async () => {
    const move = (id: string, bank: string, known = false) => () => q(`INSERT INTO kiot_quy_chuyen (tenant_id, transfer_ref, transfer_no, from_code, to_code, from_bank, amount, transfer_date, shift, reason_code, recv_reason_code, created_by, updated_by, quay_id, ca_id)
      SELECT $1::bigint, $2, $3, '00000', 'CN02', $4, 100000, $5, 'Ca 1', 'X', 'Y', 'test', 'test', c.quay_id, c.id FROM (SELECT 1) x LEFT JOIN kiot_ca c ON ${known} AND c.tenant_id = $1::bigint AND c.status = 'open'`, [A.tenant, `kiot.cash-transfer:${id.padEnd(26, '0')}`, `PCT-${id}`, bank, today()]);
    const g = await shift(A, '500000', move('K0', '', true));
    expect(g.report).toMatchObject({ expected_cash: '508000', difference: '-8000', cash_transfer_out: '100000' });
    await round(2);
    expect(await deliveryOf(A.tenant, g.ref)).toMatchObject({ status: 'posted', payload: { lines: [{ reasonCode: 'POS-THIEU-KET', amount: 8000 }] } });
    const c = await shift(A, '508000', move('K1', ''));
    await round(2);
    expect(await deliveryOf(A.tenant, c.ref)).toMatchObject({ status: 'rejected_blocked', code: 'SHIFT_CASH_TRANSFER', sent_count: 0 });
    expect((await deliveryOf(A.tenant, c.ref))?.message).toContain('PCT-K1');
    expect(await resend(c.ref)).toMatchObject({ result: 'refused', code: 'SHIFT_CASH_TRANSFER' });
    const b = await shift(A, '600000', move('K2', 'VCB'));
    await round(2);
    expect((await deliveryOf(A.tenant, b.ref))?.status).toBe('posted');
  });

  it('tắt công tắc, hoặc hệ khác đang ghi sổ: phiếu giữ lại kèm lý do; cửa hàng không nối Kế toán thì không xếp gì', async () => {
    const alone = await shift(B, '600000');
    await pump(B.tenant);
    expect([alone.report.difference, (await deliveries(B.tenant)).length]).toEqual(['-8000', 0]);

    const off = await turn(A, false);
    expect([off.statusCode, off.json().data.cash_diff_journal]).toEqual([200, false]);
    const c = await shift(A, '600000');
    await round(2);
    expect(await deliveryOf(A.tenant, c.ref)).toMatchObject({ ledger: 'hold', code: 'CASH_DIFF_OFF', sent_count: 0 });
    expect((await turn(A, true)).json().data.cash_diff_journal).toBe(true);

    await connect(B.tenant, fake.url, 'kt_ket_00000000');
    for (const [from, to] of [['native', 'legacy'], ['legacy', 'shadow']]) expect((await api(B, 'PUT', '/cai-dat/cat-chuyen', { from, to, reason: 'thử lệch két' })).statusCode).toBe(200);
    const h = await shift(B, '600000');
    await round(2, B);
    expect(await deliveryOf(B.tenant, h.ref)).toMatchObject({ ledger: 'hold', code: 'CUTOVER_NO_POST', sent_count: 0 });
  });

  it('thu ngân không đổi được công tắc', async () => {
    expect((await env.req('PUT', '/api/v1/kiot/ke-toan/lech-ket', A.cashier, { cash_diff_journal: false })).statusCode).toBe(403);
    expect((await api(A, 'GET', '/ke-toan')).json().data.cash_diff_journal).toBe(true);
  });

  it('đối soát ngày: ca lệch chưa gửi thì nêu ra, gửi rồi thì khớp; không cộng vào tổng bán, thu, chuyển tiền', async () => {
    const day = async () => (await api(A, 'GET', `/ke-toan/doi-soat?date=${today()}`)).json().data;
    await round(3);
    const before = await day(), c = await shift(A, '606000'), open = await day();
    expect(open.differences.find((d: { doc_ref: string }) => d.doc_ref === c.ref)).toMatchObject({ result: 'not_queued', kiot_total: '2000' });
    await round(2);
    const after = await day();
    expect(after.differences.find((d: { doc_ref: string }) => d.doc_ref === c.ref)).toBeUndefined();
    expect([after.counts.posted - before.counts.posted, after.counts.only_in_ledger, Number(after.sale_total) - Number(before.sale_total), after.receipt_total, after.transfer_total])
      .toEqual([2, before.counts.only_in_ledger, 108000, before.receipt_total, before.transfer_total]);
  });

  it('tự kiểm: thiếu lý do, thiếu đối tượng CN của chi nhánh thì báo hỏng; đủ thì đạt; tắt công tắc thì không kiểm', async () => {
    const line = async () => (await api(A, 'POST', '/ke-toan/tu-kiem', {})).json().data.checks.find((c: { code: string }) => c.code === 'CASH_DIFF');
    const reason = (code: string, x = {}) => ({ code, kind: 'journal', debitAccount: '1381', creditAccount: '1111', isActive: true, ...x });
    fake.lists['/api/v1/posting/reasons'] = [reason('POS-THIEU-KET'), reason('POS-THUA-KET', { creditAccount: null })];
    const bad = await line();
    expect(bad.level).toBe('fail');
    for (const s of ['POS-THUA-KET ở Kế toán chưa khai đủ tài khoản', 'chưa có đối tượng CN-00000']) expect(bad.message).toContain(s);
    fake.lists['/api/v1/posting/reasons'] = [reason('POS-THIEU-KET'), reason('POS-THUA-KET')];
    fake.lists['/api/v1/partners'] = [{ code: 'CN-00000' }];
    expect((await line()).level).toBe('ok');
    await turn(A, false);
    expect(await line()).toBeUndefined();
    await turn(A, true);
  });
});
