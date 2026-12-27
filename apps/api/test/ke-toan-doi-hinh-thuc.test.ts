// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:25 PM Johnny Chu - Chu Hoàng Anh] P4-3HT — đổi, chia hình thức của khoản đã thu thì tiền ở Kế toán theo đúng hình thức mới, không ghi đôi, không mất. PostgreSQL và HTTP thật, đầu Kế toán GIẢ giữ luật mã khoản thu (so-tien-gia.ts).
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, pump, q, skipWait } from './gia-lap/cua-hang.js';
import { khung } from './quy-khung.js';

const ID = 1_860_000 + (Date.now() % 9000), T = String(ID);
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, fake: FakeKetoan, Q = '', AO = '', truoc = '', seq = 0;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
const L = (...x: [string, string][]) => x.map(([method, amount]) => ({ method, amount }));
const khach = () => ({ partner_name: 'Cô Ba', partner_phone: `09680${String(++seq).padStart(5, '0')}` });
const cu = khach();
const ban = (qty: string, payments: Row[], them: Row = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: AO, qty }], payments, ...them }));
const thu = async (p: Row, payments: Row[]): Promise<Row> => (await k.ok(k.goi('ql', 'POST', '/kiot/thu-no', { quay: Q, partner_code: p.partner_phone, payments }))).receipts[0];
const sua = (origin_id: string, ...x: [string, string][]) => k.ok(k.goi('ql', 'POST', '/kiot/khoan-thu/hinh-thuc', { origin_id, lines: L(...x) }));
const maThu = async (table: 'kiot_debt_receipt' | 'kiot_sale_payment', where: string, v: string) => (await q<{ c: string }>(`SELECT collection_id AS c FROM ${table} WHERE ${where} = $1 ORDER BY id`, [v])).map((x) => x.c);
const maDon = async (ref: string) => maThu('kiot_sale_payment', 'sale_id', (await q<{ id: string }>('SELECT id FROM kiot_sale WHERE doc_ref = $1', [ref]))[0]!.id);
const send = async (n = 3) => { for (let i = 0; i < n; i++) { await skipWait(T); await deliver(T); } }; // phần sau chờ phần đầu nên cần hơn một lượt
const sync = async () => { await pump(T); await send(); };
const rows = async (ref: string) => (await deliveries(T)).filter((d) => d.doc_ref === ref).map((d) => [d.version, d.status, d.code]);
const last = async (ref: string) => (await deliveries(T)).filter((d) => d.doc_ref === ref).at(-1);
const money = (...refs: string[]) => fake.money.received(refs);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const day = () => k.ok(k.goi('ql', 'GET', `/kiot/ke-toan/doi-soat?date=${today()}`));
/** Mọi chỗ lệch của ngày, trừ đơn bán trước khi nối Kế toán (luôn được nêu là không có trong hàng đợi). */
const lech = async (): Promise<Row[]> => (await day()).differences.filter((d: Row) => d.doc_ref !== truoc);

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  k = await khung('kiotkht', { ql: { tenant: ID, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua', 'kiot:ke-toan-xem', 'kiot:ke-toan-gui'] } });
  Q = `HK${k.RUN}`;
  await k.quay(ID, Q, `K${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `K${k.RUN}`, '1000');
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, reason: 'thử đổi hình thức' }));
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  truoc = (await ban('1', [], { ...cu, debt: '100000' })).sale_id; await pump(T); // bán trước khi nối: đơn này không ở Kế toán
  await connect(T, fake.url, 'kt_doi_hinh_thuc_0000000000000');
});
afterAll(async () => { await k?.dong(); await fake?.stop(); });
beforeEach(() => fake.reset());

describe('đổi hình thức của tiền trên đơn', () => {
  const replay = (ref: string) => q("UPDATE event_deliveries SET status = 'pending', next_at = now() - interval '1 second', done_at = NULL, consumed_at = NULL WHERE consumer = 'kiot.accounting-queue' AND event_id IN (SELECT id FROM event_outbox WHERE subject = $1)", [ref]);
  it('đơn đã ghi sổ: chia rồi đổi lại ⇒ mỗi lần một phiên bản kế tiếp của cùng phiếu, phần đầu giữ mã gốc; sự kiện lặp không thêm bản', async () => {
    const s = await ban('3', L(['TM', '300000'])); await sync();
    const ref = s.sale_id, [c] = await maDon(ref);
    expect(money(ref)).toEqual({ TM: 300000 });
    await sua(c!, ['CK', '100000'], ['TM', '200000']); await sync();
    expect(await rows(ref)).toEqual([[1, 'cancelled', 'SUPERSEDED'], [2, 'posted', '']]);
    expect((await last(ref))!.payload).toMatchObject({ version: 2, payments: [{ methodCode: 'CK', amount: 100000, collectionId: c }, { methodCode: 'TM', amount: 200000, collectionId: `${c}:s2` }], totals: { total: 300000 } });
    expect(money(ref)).toEqual({ CK: 100000, TM: 200000 });
    await sua(c!, ['POS', '300000']);
    await sync(); await replay(ref); await sync();
    expect((await rows(ref)).map((r) => r[1])).toEqual(['cancelled', 'cancelled', 'posted']);
    expect(money(ref)).toEqual({ POS: 300000 });
  });
  it('sửa trước khi gửi: chỉ một phiếu, theo hình thức mới', async () => {
    const s = await ban('1', L(['TM', '100000'])); await sua((await maDon(s.sale_id))[0]!, ['CK', '100000']); await sync();
    expect(await rows(s.sale_id)).toEqual([[1, 'posted', '']]);
    expect(money(s.sale_id)).toEqual({ CK: 100000 });
  });
});

describe('đổi hình thức của phiếu thu', () => {
  it('phiếu thu nợ đã ghi sổ: phần đầu là bản kế tiếp của phiếu gốc, phần sau là phiếu riêng gửi sau; chia về đơn nối tiếp; đối soát khớp', async () => {
    const p = khach(), a = await ban('1', [], { ...p, debt: '100000' }), b = await ban('2', [], { ...p, debt: '200000' });
    const r = await thu(p, L(['TM', '250000'])), ref = r.receipt_id, [c] = await maThu('kiot_debt_receipt', 'doc_ref', ref); await sync();
    await sua(c!, ['CK', '120000'], ['TM', '130000']); await pump(T); await send(1);
    expect((await last(`${ref}:s2`))?.status).toBe('queued'); // cùng lượt với phần đầu thì chưa đi: phần đầu còn giữ đủ tiền cũ
    await send();
    expect(await rows(ref)).toEqual([[1, 'cancelled', 'SUPERSEDED'], [2, 'posted', '']]);
    expect((await last(ref))!.payload).toMatchObject({ methodCode: 'CK', collectionId: c, totals: { total: 120000 }, lines: [{ amount: 100000, invoiceDocKey: a.sale_id }, { amount: 20000, invoiceDocKey: b.sale_id }] });
    expect(await last(`${ref}:s2`)).toMatchObject({ status: 'posted', version: 1, doc_no: `${r.receipt_no}-2`, payload: { docNo: `${r.receipt_no}-2`, methodCode: 'TM', collectionId: `${c}:s2`, totals: { total: 130000 }, lines: [{ amount: 130000, invoiceDocKey: b.sale_id }] } });
    expect(money(ref)).toEqual({ CK: 120000, TM: 130000 });
    const order = [...fake.created.keys()];
    expect(order.indexOf(`${ref}:s2@1`)).toBeGreaterThan(order.indexOf(`${ref}@2`));
    // gộp lại một hình thức: phần sau được báo huỷ, không còn tiền thừa; ngày vẫn khớp
    await sua(c!, ['POS', '250000']); await sync();
    expect(await rows(`${ref}:s2`)).toEqual([[1, 'cancelled', '']]);
    expect(money(ref)).toEqual({ POS: 250000 });
    const x = await day();
    expect([await lech(), x.receipt_total, x.posted_receipt_total]).toEqual([[], '250000', '250000']);
    // chia lần nữa: phiếu phần sau sống lại bằng phiên bản kế tiếp
    await sua(c!, ['TM', '50000'], ['CK', '200000']); await sync();
    expect(await rows(`${ref}:s2`)).toEqual([[1, 'cancelled', 'SUPERSEDED'], [2, 'posted', '']]);
    expect(money(ref)).toEqual({ TM: 50000, CK: 200000 });
    expect(await lech()).toEqual([]);
  });
  it('chia ngay sau khi thu, chưa gửi gì: hai phiếu, đúng một lần mỗi phiếu; chia rồi gộp lại trước khi gửi thì phần sau không đi', async () => {
    const p = khach(); await ban('4', [], { ...p, debt: '400000' });
    const r1 = (await thu(p, L(['TM', '100000']))).receipt_id, r2 = (await thu(p, L(['TM', '100000']))).receipt_id;
    const [[c1], [c2]] = [await maThu('kiot_debt_receipt', 'doc_ref', r1), await maThu('kiot_debt_receipt', 'doc_ref', r2)];
    await sua(c1!, ['CK', '40000'], ['TM', '60000']);
    await sua(c2!, ['CK', '40000'], ['TM', '60000']); await pump(T); await sua(c2!, ['CK', '100000']); await sync();
    expect([await rows(r1), await rows(`${r1}:s2`), await rows(r2), await rows(`${r2}:s2`)]).toEqual([[[1, 'posted', '']], [[1, 'posted', '']], [[1, 'posted', '']], [[1, 'cancelled', 'VOIDED_BEFORE_SEND']]]);
    expect([money(r1), money(r2), fake.cancels]).toEqual([{ CK: 40000, TM: 60000 }, { CK: 100000 }, []]);
    expect(await lech()).toEqual([]);
  });
  it('lời báo huỷ phần sau chưa có trả lời mà lại chia lần nữa: chờ người, không gửi đè; huỷ xong gửi lại thì đủ tiền', async () => {
    const p = khach(); await ban('1', [], { ...p, debt: '100000' });
    const ref = (await thu(p, L(['TM', '100000']))).receipt_id, [c] = await maThu('kiot_debt_receipt', 'doc_ref', ref), s2 = `${ref}:s2`;
    await sua(c!, ['CK', '40000'], ['TM', '60000']); await sync();
    await sua(c!, ['CK', '100000']); fake.cancelFaults = ['chet-truoc']; await pump(T); await send(1);
    expect((await last(s2))?.status).toBe('unknown_timeout');
    await sua(c!, ['CK', '30000'], ['TM', '70000']); await pump(T);
    expect(await last(s2)).toMatchObject({ version: 2, status: 'rejected_blocked', code: 'PRIOR_CANCEL_PENDING' });
    const again = async () => (await k.ok(k.goi('ql', 'POST', '/kiot/ke-toan/gui-lai', { doc_refs: [s2] }))).results[0];
    expect(await again()).toMatchObject({ result: 'refused', code: 'PRIOR_CANCEL_PENDING' });
    await send();
    expect((await rows(s2))[0]![1]).toBe('cancelled');
    expect(await again()).toMatchObject({ result: 'queued' });
    await send();
    expect(money(ref)).toEqual({ CK: 30000, TM: 70000 });
  });
  it('tiền QR thu ngân tự xác nhận: đổi thành tiền mặt và chuyển khoản, phiếu bán không đổi', async () => {
    const s = await ban('2', L(['TM', '50000'], ['QR', '150000']), { qr_wait: true, ...khach() });
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${s.sale_id}/qr/xac-nhan`, { amount: '150000' })); await sync();
    const ref = s.sale_id.replace('kiot.sale:', 'kiot.qr_receipt:'), qr = (await maDon(s.sale_id))[1]!;
    expect(money(ref, s.sale_id)).toEqual({ TM: 50000, QR: 150000 });
    await sua(qr, ['TM', '90000'], ['CK', '60000']); await sync();
    expect([await rows(s.sale_id), await rows(ref), await rows(`${ref}:s2`)]).toEqual([[[1, 'posted', '']], [[1, 'cancelled', 'SUPERSEDED'], [2, 'posted', '']], [[1, 'posted', '']]]);
    expect(money(ref, s.sale_id)).toEqual({ TM: 140000, CK: 60000 });
    expect(await lech()).toEqual([]);
  });
  it('phiếu gốc bị chặn vì trừ vào đơn không ở Kế toán: phần sau cũng chặn, không tự đi', async () => {
    await ban('1', [], { ...cu, debt: '100000' });
    const ref = (await thu(cu, L(['TM', '200000']))).receipt_id; await sua((await maThu('kiot_debt_receipt', 'doc_ref', ref))[0]!, ['CK', '100000'], ['TM', '100000']); await sync();
    for (const x of [ref, `${ref}:s2`]) expect(await rows(x)).toEqual([[1, 'rejected_blocked', 'DEBT_SALE_NOT_IN_LEDGER']]);
    expect(money(ref)).toEqual({});
  });
  it('phiếu gốc đang bị giữ thì phần sau cũng giữ; quầy đã trả quyền ghi sổ thì bản ở Kế toán giữ nguyên', async () => {
    const p = khach(); await ban('4', [], { ...p, debt: '400000' });
    const sent = (await thu(p, L(['TM', '100000']))).receipt_id; await sync();
    for (const [from, to] of [['native', 'legacy'], ['legacy', 'shadow']]) await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/cat-chuyen', { from, to, quay: Q, reason: 'thử P4-3HT' }));
    const [held, later] = [(await thu(p, L(['TM', '100000']))).receipt_id, (await thu(p, L(['TM', '100000']))).receipt_id];
    for (const r of [sent, held]) await sua((await maThu('kiot_debt_receipt', 'doc_ref', r))[0]!, ['CK', '30000'], ['TM', '70000']);
    await pump(T); // giữ ngay lúc xếp, không đợi tới lúc gửi
    expect([(await last(`${sent}:s2`))?.ledger, (await last(`${held}:s2`))?.ledger]).toEqual(['hold', 'hold']);
    await send();
    expect([await rows(sent), await rows(`${sent}:s2`), await rows(held), await rows(`${held}:s2`)]).toEqual([[[1, 'posted', '']], [[1, 'not_configured', 'CUTOVER_NO_POST']], [[1, 'not_configured', 'CUTOVER_NO_POST']], [[1, 'not_configured', 'CUTOVER_NO_POST']]]);
    expect(money(sent, held)).toEqual({ TM: 100000 });
    // quầy được ghi sổ trở lại rồi mới sửa: phiếu gốc vẫn giữ nên phần sau cũng giữ
    await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/cat-chuyen', { from: 'shadow', to: 'frozen', quay: Q, reason: 'thử P4-3HT' }));
    await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/cat-chuyen', { from: 'frozen', to: 'kiot', quay: Q, reason: 'thử P4-3HT', facts: { pos_shifts_closed: true, pos_pending_posting: 0, reconciliation_run_id: 'run-p4-3ht' } }));
    await sua((await maThu('kiot_debt_receipt', 'doc_ref', later))[0]!, ['CK', '30000'], ['TM', '70000']); await sync();
    expect(await last(`${later}:s2`)).toMatchObject({ ledger: 'hold', code: 'CUTOVER_NO_POST', sent_count: 0 });
  });
});
