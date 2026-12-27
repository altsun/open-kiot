// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:08 PM Johnny Chu - Chu Hoàng Anh] P4-3TN — phiếu thu nợ từ lúc thu ở quầy tới cửa nạp Kế toán. PostgreSQL và HTTP thật, đầu Kế toán GIẢ.
//   Khuôn mong đợi chép tay từ open-ketoan@e387cf7f4:modules/pos/api/debt.ts:137-156 (chứng từ module pos đang gửi).
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, pump, q, skipWait } from './gia-lap/cua-hang.js';
import { khung } from './quy-khung.js';

const ID = 1_820_000 + (Date.now() % 9000), T = String(ID);
let k: Awaited<ReturnType<typeof khung>>, fake: FakeKetoan, Q = '', AO = '', seq = 0;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
interface Sale { sale_id: string; sale_no: string }
interface Receipt { receipt_id: string; receipt_no: string; method: string; amount: string }
const khach = () => `09570${String(++seq).padStart(5, '0')}`;
const no = (phone: string, debt = '100000'): Promise<Sale> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: AO, qty: String(Number(debt) / 100000) }], payments: [], debt, partner_name: 'Cô Ba', partner_phone: phone }));
const thu = async (phone: string, payments: object[], extra: object = {}): Promise<Receipt[]> => (await k.ok(k.goi('ql', 'POST', '/kiot/thu-no', { quay: Q, partner_code: phone, payments, ...extra }))).receipts;
const send = async () => { await skipWait(T); await deliver(T); };
const sync = async () => { await pump(T); await send(); };
const row = async (ref: string) => (await deliveries(T)).find((d) => d.doc_ref === ref);
const order = () => [...fake.created.keys()].map((x) => x.split('@')[0]);
const cutover = (from: string, to: string, facts?: object) => k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/cat-chuyen', { from, to, quay: Q, reason: 'thử P4-3TN', ...(facts ? { facts } : {}) }));
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  k = await khung('kiotktn', { ql: { tenant: ID, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua', 'kiot:ke-toan-xem', 'kiot:ke-toan-gui'] } });
  Q = `TN${k.RUN}`;
  await k.quay(ID, Q, `K${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `K${k.RUN}`, '1000');
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, reason: 'thử thu nợ' }));
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
});
afterAll(async () => { await k?.dong(); await fake?.stop(); });
beforeEach(() => fake.reset());

describe('phiếu thu nợ sang Kế toán', () => {
  const cu = khach();
  let before: Sale;
  it('bán nợ trước khi nối Kế toán: thu nợ sau đó giữ lại, vì khoản nợ không nằm ở sổ đó', async () => {
    before = await no(cu);
    await pump(T);
    await connect(T, fake.url, 'kt_thu_no_00000000000000000');
    const [r] = await thu(cu, [{ method: 'TM', amount: '40000' }]);
    await sync();
    expect(await row(r!.receipt_id)).toMatchObject({ ledger: 'hold', code: 'ORIGINAL_NOT_IN_LEDGER', sent_count: 0 });
  });
  it('mỗi hình thức một phiếu, đúng khuôn module pos, chia về từng đơn, tới sau mọi đơn liên quan, đúng một lần', async () => {
    const p = khach(), a = await no(p), b = await no(p, '300000');
    const rs = await thu(p, [{ method: 'TM', amount: '150000' }, { method: 'CK', amount: '50000', reference: 'FT01' }]);
    await sync(); await send(); await send();
    expect(await Promise.all(rs.map((r) => row(r.receipt_id)))).toMatchObject([{ doc_type: 'customer_payment', status: 'posted', version: 1, sent_count: 1, doc_no: rs[0]!.receipt_no }, { status: 'posted', sent_count: 1 }]);
    const ids = (await q<{ collection_id: string }>('SELECT collection_id FROM kiot_debt_receipt WHERE doc_ref = ANY($1) ORDER BY id', [rs.map((r) => r.receipt_id)])).map((x) => x.collection_id);
    const doc = (await row(rs[0]!.receipt_id))!.payload!;
    expect(doc).toMatchObject({ docType: 'customer_payment', docKey: rs[0]!.receipt_id, version: 1, docNo: rs[0]!.receipt_no, docDate: today(), branchCode: 'CN1', partner: { code: p, name: 'Cô Ba' }, methodCode: 'TM', direction: 'in', collectionId: ids[0],
      lines: [{ lineKey: '1', amount: 100000, invoiceDocKey: a.sale_id }, { lineKey: '2', amount: 50000, invoiceDocKey: b.sale_id }], totals: { total: 150000 } });
    expect((await row(rs[1]!.receipt_id))!.payload).toMatchObject({ methodCode: 'CK', collectionId: ids[1], lines: [{ amount: 50000, invoiceDocKey: b.sale_id }], totals: { total: 50000 } });
    const o = order();
    for (const r of rs) for (const s of [a, b]) expect(o.indexOf(r.receipt_id)).toBeGreaterThan(o.indexOf(s.sale_id));
    for (const r of rs) expect(fake.created.get(`${r.receipt_id}@1`)).toBe(1);
  });
  it('đơn bán còn kẹt thì phiếu thu chờ; mất trả lời và sự kiện giao lặp cũng không ghi hai lần', async () => {
    const p = khach(), s = await no(p), [r] = await thu(p, [{ method: 'POS', amount: '100000' }]);
    fake.unknownBranch = ''; fake.poison.add(s.sale_id);
    await sync(); await send();
    expect(await row(s.sale_id)).toMatchObject({ status: 'rejected_blocked' });
    expect(await row(r!.receipt_id)).toMatchObject({ status: 'queued', sent_count: 0 });
    fake.poison.clear();
    await k.ok(k.goi('ql', 'POST', '/kiot/ke-toan/gui-lai', { doc_refs: [s.sale_id] }));
    await send();
    expect((await row(s.sale_id))?.status).toBe('posted');
    fake.faults = ['chet-sau']; await send(); // đã ghi rồi mới đứt mạng
    await q("UPDATE event_deliveries SET status = 'pending', next_at = now() - interval '1 second', done_at = NULL, consumed_at = NULL WHERE consumer = 'kiot.accounting-queue' AND event_id IN (SELECT id FROM event_outbox WHERE subject = $1)", [r!.receipt_id]);
    await sync(); await send(); await send();
    expect((await deliveries(T)).filter((d) => d.doc_ref === r!.receipt_id)).toMatchObject([{ status: 'posted', version: 1 }]);
    expect(fake.created.get(`${r!.receipt_id}@1`)).toBe(1);
    expect(fake.bodies.get(`${r!.receipt_id}@1`)?.size).toBe(1);
  });
  it('một lần thu trừ vào đơn có ở Kế toán và đơn không có: chặn chờ người, không gửi thiếu; gửi lại cũng không lọt', async () => {
    const moi = await no(cu), [r] = await thu(cu, [{ method: 'TM', amount: '160000' }]); // 60.000 còn lại của đơn cũ + 100.000 đơn mới
    await sync();
    expect((await row(moi.sale_id))?.status).toBe('posted');
    expect(await row(r!.receipt_id)).toMatchObject({ ledger: 'post', status: 'rejected_blocked', code: 'DEBT_SALE_NOT_IN_LEDGER', sent_count: 0 });
    const again = await k.ok(k.goi('ql', 'POST', '/kiot/ke-toan/gui-lai', { doc_refs: [r!.receipt_id] }));
    expect(again.results[0]).toMatchObject({ result: 'refused', code: 'DEPENDS_ON_MISSING', message: expect.stringContaining(before.sale_id) });
    await send();
    expect(fake.docs.has(r!.receipt_id)).toBe(false);
  });
  it('đối soát ngày tính phiếu thu nợ vào tiền thu; mất ở Kế toán thì nêu đúng số phiếu', async () => {
    const p = khach(); await no(p); const [r] = await thu(p, [{ method: 'TM', amount: '70000' }]);
    await sync(); await send();
    const day = async () => k.ok(k.goi('ql', 'GET', `/kiot/ke-toan/doi-soat?date=${today()}`));
    const x = await day(), posted = (await q<{ n: string }>("SELECT sum(r.amount)::bigint::text AS n FROM kiot_debt_receipt r JOIN kiot_accounting_delivery d ON d.doc_ref = r.doc_ref WHERE r.tenant_id = $1 AND d.status = 'posted'", [T]))[0]!.n;
    expect(x.posted_receipt_total).toBe(posted);
    expect(x.differences.map((d: { doc_ref: string }) => d.doc_ref)).not.toContain(r!.receipt_id);
    fake.docs.delete(r!.receipt_id);
    expect((await day()).differences).toContainEqual(expect.objectContaining({ doc_ref: r!.receipt_id, doc_no: r!.receipt_no, result: 'missing_in_ledger', kiot_total: '70000' }));
  });
  it('quầy chưa được Kiot ghi sổ: phiếu thu giữ lại; phiếu xếp lúc còn được ghi mà quầy đã trả quyền thì cũng không gửi', async () => {
    const p = khach(); await no(p, '200000'); await sync();
    const [r1] = await thu(p, [{ method: 'TM', amount: '50000' }]); await pump(T);
    await cutover('native', 'legacy'); await cutover('legacy', 'shadow');
    const [r2] = await thu(p, [{ method: 'TM', amount: '50000' }]);
    await pump(T); // giữ ngay lúc xếp, không đợi tới lúc gửi
    expect([(await row(r1!.receipt_id))?.ledger, (await row(r2!.receipt_id))?.ledger]).toEqual(['post', 'hold']);
    await send(); await send();
    for (const r of [r1, r2]) expect(await row(r!.receipt_id)).toMatchObject({ ledger: 'hold', code: 'CUTOVER_NO_POST', sent_count: 0 });
  });
  it('đơn đang bị giữ: quầy được ghi sổ trở lại rồi mới thu nợ thì phiếu thu vẫn giữ theo đơn', async () => {
    const p = khach(), s = await no(p); await sync(); // bán lúc chạy thử
    expect(await row(s.sale_id)).toMatchObject({ ledger: 'hold', code: 'CUTOVER_NO_POST' });
    await cutover('shadow', 'frozen'); await cutover('frozen', 'kiot', { pos_shifts_closed: true, pos_pending_posting: 0, reconciliation_run_id: 'run-p4-3tn' });
    const [r] = await thu(p, [{ method: 'TM', amount: '100000' }]);
    await sync(); await send();
    expect(await row(r!.receipt_id)).toMatchObject({ ledger: 'hold', code: 'ORIGINAL_ON_HOLD', sent_count: 0 });
    expect(fake.docs.has(r!.receipt_id)).toBe(false);
  });
});
