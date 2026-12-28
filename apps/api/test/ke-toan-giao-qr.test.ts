// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:31 PM Johnny Chu - Chu Hoàng Anh] P4-2 — đơn chờ tiền QR sang Kế toán, theo module pos (open-ketoan@e387cf7f4:modules/pos/api/domain/qr-receipt.ts:1-45, actions/order-qr-confirm.ts:47-55,
//   actions/order-cancel.ts:41, ghi-so.ts:101-113): lúc bán ghi doanh thu + công nợ, tiền về là phiếu thu riêng, huỷ thì rút khỏi hàng đợi hoặc báo huỷ. PostgreSQL và HTTP thật, đầu Kế toán GIẢ.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, deliveryOf, openShops, pump, q, skipWait, type Shop } from './gia-lap/cua-hang.js';

const BASE = 1_600_000 + (Date.now() % 9000) * 2;
let env: Awaited<ReturnType<typeof openShops>>, fake: FakeKetoan, A: Shop, B: Shop;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiotq', [BASE, BASE + 1]);
  [A, B] = env.shops as [Shop, Shop];
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  for (const s of [A, B]) await connect(s.tenant, fake.url, 'kt_qr_00000000');
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); }); beforeEach(() => { fake.reset(); });

const receiptOf = (ref: string) => ref.replace('kiot.sale:', 'kiot.qr_receipt:');
const round = async (n = 1, s = A) => { for (let i = 0; i < n; i++) { await pump(s.tenant); await skipWait(s.tenant); await deliver(s.tenant); } };
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

describe('P4-2 đơn chờ tiền QR (đầu Kế toán giả)', () => {
  it('đang chờ: gửi đơn với phần đã thu, phần QR để công nợ mở; chưa có phiếu thu', async () => {
    const s = await A.sellQr('30000');
    await round();
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'posted', next_step: 'none', code: '' });
    expect((await deliveryOf(A.tenant, s.ref))?.payload).toMatchObject({ docType: 'sale', totals: { total: 108000 }, payments: [{ methodCode: 'TM', amount: 30000 }] });
    expect(((await deliveryOf(A.tenant, s.ref))?.payload as { payments: unknown[] }).payments).toHaveLength(1);
    expect(await deliveryOf(A.tenant, receiptOf(s.ref))).toBeUndefined();
  });

  it('tiền về TRƯỚC khi gửi: phiếu bán không đổi nội dung, thêm một phiếu thu gửi sau phiếu bán', async () => {
    const s = await A.sellQr();
    await A.qrPaid(s.ref, s.waiting, 'manual');
    fake.faults = ['500-truoc']; // phiếu bán chưa tới Kế toán thì phiếu thu chưa được đi
    await round();
    expect([fake.batchSizes, (await deliveryOf(A.tenant, receiptOf(s.ref)))?.sent_count]).toEqual([[1], 0]);
    await round(3);
    expect((await deliveryOf(A.tenant, s.ref))?.payload).toMatchObject({ version: 1, payments: [] });
    const rc = await deliveryOf(A.tenant, receiptOf(s.ref));
    expect(rc).toMatchObject({ doc_type: 'customer_payment', status: 'posted', version: 1 });
    expect(rc?.payload).toMatchObject({ docType: 'customer_payment', direction: 'in', methodCode: 'QR', docNo: s.no, docDate: today(), totals: { total: 108000 }, lines: [{ amount: 108000, invoiceDocKey: s.ref }] });
    const [row] = await q<{ qr_collection_id: string }>('SELECT qr_collection_id FROM kiot_sale WHERE doc_ref = $1', [s.ref]);
    expect((rc?.payload as { collectionId: string }).collectionId).toBe(row?.qr_collection_id);
    expect([...fake.docs.keys()].filter((k) => k.endsWith(s.ref.slice(10)))).toEqual([s.ref, receiptOf(s.ref)]);
  });

  // [2026-12-28 06:24 PM Johnny Chu - Chu Hoàng Anh] L3-DOT-5 — open-pos@104b3075:includes/class-tgs-pos-qr-gateway.php:325 gửi lại một lần sau 60 giây; Kiot gửi lại theo hàng đợi chung tới khi ghi được
  it('phiếu thu tiền QR gặp lỗi tạm: chờ rồi tự gửi lại, kể cả lần trước Kế toán đã ghi mà mất trả lời; chỉ một phiếu thu', async () => {
    for (const fault of ['500-truoc', 'chet-sau'] as const) {
      const s = await A.sellQr(), rc = receiptOf(s.ref);
      await round();
      await A.qrPaid(s.ref, s.waiting, 'manual');
      fake.faults = [fault];
      await pump(A.tenant); await skipWait(A.tenant);
      const at = Date.now();
      await deliver(A.tenant);
      const held = (await deliveryOf(A.tenant, rc))!;
      expect([held.status === 'posted', held.next_at.getTime() > at], fault).toEqual([false, true]);
      await round(3);
      expect([(await deliveryOf(A.tenant, rc))?.status, fake.created.get(`${rc}@1`), fake.created.get(`${s.ref}@1`)], fault).toEqual(['posted', 1, 1]);
    }
  });

  it('gửi rồi tiền mới về: phiếu bán không gửi lại, phiếu thu mang ngày tiền về (giờ VN) và mã giao dịch ngân hàng', async () => {
    const s = await A.sellQr('8000');
    await round();
    const bills = fake.posts;
    await A.qrPaid(s.ref, s.waiting, 'bank', { payment_ref: 'FT2712', paid_at: '2026-12-28T18:30:00Z' });
    await round(2);
    expect(fake.posts).toBe(bills + 1);
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ sent_count: 1, version: 1, status: 'posted' });
    expect((await deliveryOf(A.tenant, receiptOf(s.ref)))?.payload).toMatchObject({ docDate: '2026-12-29', docNo: 'FT2712', totals: { total: 100000 } });
  });

  it('huỷ TRƯỚC khi gửi: không gửi gì sang Kế toán', async () => {
    const s = await A.sellQr();
    await pump(A.tenant);
    await A.voidSale(s.ref);
    await round(2);
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'cancelled', next_step: 'none', sent_count: 0, code: 'VOIDED_BEFORE_SEND' });
    // đơn huỷ khi cả hai sự kiện còn nằm trong outbox, và khi hàng đợi giao trước lúc sự kiện huỷ tới
    const t = await A.sellQr();
    await pump(A.tenant);
    await A.voidSale(t.ref);
    await skipWait(A.tenant); await deliver(A.tenant);
    expect(await deliveryOf(A.tenant, t.ref)).toMatchObject({ status: 'cancelled', sent_count: 0 });
    await round();
    expect([fake.docs.has(s.ref), fake.docs.has(t.ref), fake.cancels]).toEqual([false, false, []]);
    expect((await q<{ accounting_status: string }>('SELECT accounting_status FROM kiot_sale WHERE doc_ref = $1', [s.ref]))[0]?.accounting_status).toBe('cancelled');
  });

  it('gửi rồi mới huỷ: báo Kế toán huỷ đúng chứng từ; mất trả lời thì báo lại, không gửi lại đơn', async () => {
    const s = await A.sellQr();
    await round();
    const n = fake.posts;
    await A.voidSale(s.ref, 'Khách bỏ đi');
    fake.cancelFaults = ['500-truoc', 'chet-sau'];
    await round();
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'unknown_timeout', next_step: 'cancel' });
    await round(3);
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'cancelled', next_step: 'none', message: '' });
    expect(fake.docs.get(s.ref)?.status).toBe('cancelled');
    expect(new Set(fake.cancels)).toEqual(new Set([s.ref]));
    expect(fake.posts).toBe(n);
    await round(2);
    expect(fake.cancels.length).toBeLessThanOrEqual(4);
  });

  it('Kế toán chờ duyệt: huỷ là đề xuất, giữ pending tới khi người ở Kế toán duyệt huỷ', async () => {
    fake.approval = true; fake.faults = ['cho-duyet'];
    const s = await A.sellQr();
    await round();
    await A.voidSale(s.ref);
    await round(3);
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'pending', next_step: 'lookup', code: 'CANCEL_PENDING' });
    expect(fake.cancels).toEqual([s.ref]);
    fake.docs.get(s.ref)!.status = 'cancelled';
    await round();
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'cancelled', next_step: 'none' });
  });

  it('huỷ khi lần gửi còn đang đi: chờ biết kết quả rồi huỷ; lần gửi không tới thì không gửi lại đơn đã huỷ', async () => {
    const s = await A.sellQr();
    await pump(A.tenant); await skipWait(A.tenant);
    const reply = fake.holdNext();
    const flying = deliver(A.tenant); await reply.arrived;
    await A.voidSale(s.ref); await pump(A.tenant);
    // khoá việc còn hạn: worker khác cũng chưa báo huỷ chừng nào lần gửi chưa chốt
    await deliver(A.tenant);
    expect(fake.cancels).toEqual([]);
    reply.release(); await flying;
    await round();
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'cancelled', next_step: 'none', sent_count: 1 });
    expect(fake.cancels).toEqual([s.ref]);
    expect(fake.docs.get(s.ref)?.status).toBe('cancelled');

    const lost = await A.sellQr();
    fake.faults = ['chet-truoc'];
    await round();
    await A.voidSale(lost.ref);
    await round(4);
    expect(await deliveryOf(A.tenant, lost.ref)).toMatchObject({ status: 'cancelled', next_step: 'none', code: 'LEDGER_MISSING', sent_count: 1 });
    expect(fake.docs.has(lost.ref)).toBe(false);
  });

  it('Kế toán từ chối huỷ (kỳ đã khoá): dừng chờ người, không báo đã huỷ; 401 thì tạm dừng cửa hàng và giữ việc huỷ', async () => {
    const s = await B.sellQr();
    await round(1, B);
    await B.voidSale(s.ref);
    fake.cancelFaults = ['409'];
    await round(2, B);
    expect(await deliveryOf(B.tenant, s.ref)).toMatchObject({ status: 'rejected_blocked', next_step: 'none', code: 'CANCEL_PERIOD_LOCKED' });
    expect(fake.docs.get(s.ref)?.status).toBe('posted');
    const u = await B.sellQr();
    await round(1, B);
    await B.voidSale(u.ref);
    fake.cancelFaults = ['401'];
    await round(1, B);
    expect(await deliveryOf(B.tenant, u.ref)).toMatchObject({ status: 'unknown_timeout', next_step: 'cancel' });
    expect((await q<{ p: boolean }>('SELECT paused_at IS NOT NULL AS p FROM kiot_accounting_shop WHERE tenant_id = $1', [B.tenant]))[0]?.p).toBe(true);
    await connect(B.tenant, fake.url, 'kt_qr_00000000'); await round(1, B);
    expect(fake.docs.get(u.ref)?.status).toBe('cancelled');
  });

  it('sự kiện đến ngược thứ tự và đến lặp: vẫn một phiếu bán, một phiếu thu / một lần huỷ', async () => {
    const { dispatchOnce } = await import('@bizcity/platform/core/events');
    const paid = await A.sellQr(), gone = await A.sellQr();
    await A.qrPaid(paid.ref, paid.waiting);
    await A.voidSale(gone.ref);
    // lõi giữ thứ tự trong một đơn; chỉ khi sự kiện bán hỏng hẳn (dead) thì sự kiện sau mới tới trước
    const rowsOf = async (ref: string) => (await deliveries(A.tenant)).filter((d) => d.doc_ref.endsWith(ref.slice(10))).map((d) => [d.doc_type, d.status, d.sent_count]);
    const all = (ref: string) => q(`UPDATE event_deliveries SET next_at = now() - interval '1 second', status = 'pending', done_at = NULL, consumed_at = NULL WHERE consumer = 'kiot.accounting-queue' AND event_id IN (SELECT id FROM event_outbox WHERE subject = $1)`, [ref]);
    for (const x of [paid, gone]) await q(`UPDATE event_deliveries SET status = 'dead' WHERE consumer = 'kiot.accounting-queue' AND event_id IN (SELECT id FROM event_outbox WHERE subject = $1 AND type = 'kiot.sale.confirmed')`, [x.ref]);
    const early = await dispatchOnce({ consumers: ['kiot.accounting-queue'], tenantId: A.tenant, limit: 200 });
    expect(early).toMatchObject({ done: 0, failed: 2 });
    for (const x of [paid, gone]) expect(await rowsOf(x.ref)).toEqual([]);
    for (const x of [paid, gone]) await all(x.ref);
    await round(3);
    for (const x of [paid, gone]) await all(x.ref); // giao lặp cả ba sự kiện sau khi đã xong
    await round(3);
    expect(await rowsOf(paid.ref)).toEqual([['sale', 'posted', 1], ['customer_payment', 'posted', 1]]);
    expect(await rowsOf(gone.ref)).toEqual([['sale', 'cancelled', 0]]);
    expect(fake.docs.has(gone.ref)).toBe(false);
  });

  it('đơn bán ở giai đoạn hệ khác ghi sổ: phiếu thu cũng giữ lại, huỷ không gọi Kế toán', async () => {
    const move = async (from: string, to: string) => expect((await env.req('PUT', '/api/v1/kiot/cai-dat/cat-chuyen', B.key, { from, to, reason: 'thử QR' })).statusCode).toBe(200);
    await move('native', 'legacy'); await move('legacy', 'shadow');
    const s = await B.sellQr(), g = await B.sellQr();
    await B.qrPaid(s.ref, s.waiting); await B.voidSale(g.ref);
    await round(3, B);
    expect(await deliveryOf(B.tenant, receiptOf(s.ref))).toMatchObject({ ledger: 'hold', next_step: 'none', code: 'ORIGINAL_ON_HOLD' });
    expect(await deliveryOf(B.tenant, g.ref)).toMatchObject({ status: 'cancelled', next_step: 'none' });
    expect([fake.docs.has(s.ref), fake.docs.has(receiptOf(s.ref)), fake.cancels]).toEqual([false, false, []]);
  });

  it('mạch vừa mở lại mà chỉ còn việc tra / huỷ: vẫn thử được, không kẹt', async () => {
    fake.approval = true; fake.faults = ['cho-duyet'];
    const s = await A.sellQr();
    await round();
    await q('UPDATE kiot_accounting_shop SET failures = 3 WHERE tenant_id = $1', [A.tenant]);
    fake.docs.get(s.ref)!.status = 'posted';
    await round();
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'posted' });
    expect((await q<{ failures: number }>('SELECT failures FROM kiot_accounting_shop WHERE tenant_id = $1', [A.tenant]))[0]?.failures).toBe(0);
  });
});
