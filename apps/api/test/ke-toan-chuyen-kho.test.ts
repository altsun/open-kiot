// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:16 PM Johnny Chu - Chu Hoàng Anh] P4-3CK — phiếu chuyển kho từ API tới cửa nạp Kế toán: từng đầu một chứng từ. PostgreSQL và HTTP thật, đầu Kế toán GIẢ.
//   Khuôn mong đợi chép tay từ KHO01: open-ketoan@e387cf7f4:apps/api/src/phan-he/kho/phieu-chuyen-kho.ts:396-440 (hai đầu), 943-985 (biên bản), 1040-1068 (từ chối, huỷ).
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, pump, q, skipWait } from './gia-lap/cua-hang.js';
import { khung } from './quy-khung.js';

const ID = 1_840_000 + (Date.now() % 9000), T = String(ID);
let k: Awaited<ReturnType<typeof khung>>, fake: FakeKetoan, X = '', K1 = '', K2 = '', KT = '';
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
interface Phieu { transfer_ref: string; transfer_no: string; doc_date: string }
const ship = (body: object = {}): Promise<Phieu> => k.ok(k.goi('ql', 'POST', '/kiot/chuyen-kho', { from_kho: K1, to_kho: K2, lines: [{ line_key: 'a', item_id: X, qty: '10' }], ...body }));
const step = (what: string, p: Phieu, body: object = {}) => k.ok(k.goi('ql', 'POST', `/kiot/chuyen-kho/${what}`, { transfer_ref: p.transfer_ref, ...body }));
const receive = (p: Phieu, qty: string) => step('nhan', p, { lines: [{ line_key: 'a', qty }] });
const settle = (p: Phieu, qty: string, cause: string) => step('bien-ban', p, { note: 'Kiểm lại hai kho', lines: [{ line_key: 'a', qty, cause }] });
const sync = async (n = 1) => { for (let i = 0; i < n; i++) { await pump(T); await skipWait(T); await deliver(T); } };
/** Dòng mới nhất của từng chứng từ thuộc phiếu: đuôi mã → [phiên bản, trạng thái, lượng]. */
const legs = async (p: Phieu) => Object.fromEntries((await deliveries(T)).filter((d) => d.doc_ref.startsWith(p.transfer_ref))
  .map((d) => [d.doc_ref.slice(p.transfer_ref.length) || 'out', [d.version, d.status, (d.payload?.lines as { qty: number }[] | undefined)?.[0]?.qty]]));

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  k = await khung('kiotkck', { ql: { tenant: ID, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua', 'kiot:ke-toan-xem', 'kiot:ke-toan-gui', 'kiot:chuyen-kho-chenh-lech', 'kiot:chuyen-kho-huy'] } });
  [K1, K2, KT] = ['K1', 'K2', 'KT'].map((x) => x + k.RUN) as [string, string, string];
  await k.quay(ID, `A${k.RUN}`, K1, 'CN1'); await k.quay(ID, `B${k.RUN}`, K2, 'CN2');
  X = await k.hang('ql', `X${k.RUN}`, K1, '1000');
  await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: KT, lines: [{ item_id: X, counted: '50' }] }));
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  await connect(T, fake.url, 'kt_chuyen_kho_0000');
});
afterAll(async () => { await k?.dong(); await fake?.stop(); });
beforeEach(() => fake.reset());

describe('phiếu chuyển kho sang Kế toán', () => {
  it('xuất một chứng từ, mỗi lần nhận một chứng từ theo số thực nhận; đúng khuôn từng đầu của KHO01, giá trị 0', async () => {
    const p = await ship();
    await receive(p, '4'); await receive(p, '6');
    await sync(2);
    expect(await legs(p)).toEqual({ out: [1, 'posted', 10], ':nhan:1': [1, 'posted', 4], ':nhan:2': [1, 'posted', 6] });
    const by = async (s: string) => (await deliveries(T)).find((d) => d.doc_ref === p.transfer_ref + s)!.payload;
    const line = { lineKey: 'a', sku: `X${k.RUN}`, name: `Hàng X${k.RUN}`, unit: 'Chai', amount: 0 };
    expect(await by('')).toMatchObject({ docType: 'transfer', leg: 'out', branchCode: 'CN1', toBranchCode: 'CN2', docNo: p.transfer_no, docDate: p.doc_date, description: `Xuất chuyển kho ${p.transfer_no} → CN2`, lines: [{ ...line, qty: 10, warehouseCode: K1 }], totals: { total: 0 } });
    expect(await by(':nhan:1')).toMatchObject({ docType: 'transfer', leg: 'in', branchCode: 'CN2', fromBranchCode: 'CN1', docNo: p.transfer_no, lines: [{ ...line, qty: 4, warehouseCode: K2 }], totals: { total: 0 } });
    expect(await by('')).not.toHaveProperty('fromBranchCode');
    expect(await by(':nhan:1')).not.toHaveProperty('toBranchCode');
  });

  it('dòng đã chọn lô: cả hai đầu mang số lô và hạn; dòng để tự động thì không nói lô', async () => {
    const Y = await k.hang('ql', `LO${k.RUN}`, K1, '10');
    await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: K1, lines: [{ item_id: Y, counted: '10', lots: [{ lot_no: 'L1', exp_date: '2027-06-30', qty: '4' }, { lot_no: 'L2', qty: '6' }] }] }));
    const p = await ship({ lines: [{ line_key: 'a', item_id: Y, qty: '3', lot_no: 'L1' }, { line_key: 'b', item_id: Y, qty: '2', lot_no: 'L2' }, { line_key: 'c', item_id: Y, qty: '1' }] });
    await step('nhan', p, {}); await sync(2);
    const all = (await deliveries(T)).filter((d) => d.doc_ref.startsWith(p.transfer_ref));
    expect(all.map((d) => d.status)).toEqual(['posted', 'posted']);
    for (const d of all) expect((d.payload!.lines as Record<string, unknown>[]).map((l) => [l.lineKey, l.qty, l.lotNo, l.expDate])).toEqual([['a', 3, 'L1', '2027-06-30'], ['b', 2, 'L2', undefined], ['c', 1, undefined, undefined]]);
  });

  it('đầu xuất chưa tới Kế toán thì lần nhận chưa đi; sửa xong gửi lại thì đi đủ cả hai', async () => {
    fake.unknownBranch = 'CN1';
    const p = await ship();
    await receive(p, '10'); await sync(2);
    expect(await legs(p)).toEqual({ out: [1, 'rejected_blocked', 10], ':nhan:1': [1, 'queued', undefined] });
    fake.unknownBranch = '';
    await k.ok(k.goi('ql', 'POST', '/kiot/ke-toan/gui-lai', { doc_refs: [p.transfer_ref] }));
    await sync(2);
    expect(await legs(p)).toEqual({ out: [1, 'posted', 10], ':nhan:1': [1, 'posted', 10] });
  });

  it('bỏ nhận rồi nhận lại: huỷ đúng lần nhận đó, lần sau mã mới, đầu xuất không đụng', async () => {
    const p = await ship();
    await receive(p, '10'); await sync(2);
    await step('bo-nhan', p); await sync();
    expect(fake.cancels).toEqual([`${p.transfer_ref}:nhan:1`]);
    await receive(p, '9'); await sync();
    expect(await legs(p)).toEqual({ out: [1, 'posted', 10], ':nhan:1': [1, 'cancelled', 10], ':nhan:2': [1, 'posted', 9] });
  });

  it('từ chối và huỷ phiếu: huỷ mọi chứng từ đã gửi; chưa gửi thì không gửi nữa', async () => {
    const a = await ship(), b = await ship(), c = await ship();
    await receive(b, '3'); await sync(2);
    await step('tu-choi', a, { reason: 'Sai hàng' }); await step('huy', b, { reason: 'Lập nhầm' });
    await sync();
    expect(fake.cancels.sort()).toEqual([a.transfer_ref, b.transfer_ref, `${b.transfer_ref}:nhan:1`].sort());
    expect([await legs(a), await legs(b)]).toEqual([{ out: [1, 'cancelled', 10] }, { out: [1, 'cancelled', 10], ':nhan:1': [1, 'cancelled', 3] }]);
    expect(await legs(c)).toEqual({ out: [1, 'posted', 10] });
    const e = await ship();
    await step('huy', e); await sync();
    expect(fake.docs.has(e.transfer_ref)).toBe(false);
    expect(await legs(e)).toEqual({ out: [1, 'cancelled', undefined] });
  });

  it('biên bản giao thiếu: đầu xuất có bản kế tiếp với lượng còn lại; bỏ biên bản thì lượng trở về; mỗi bản gửi đúng một lần', async () => {
    const p = await ship();
    await receive(p, '7'); await sync(2);
    await settle(p, '3', 'sender_short'); await sync();
    expect(await legs(p)).toEqual({ out: [2, 'posted', 7], ':nhan:1': [1, 'posted', 7] });
    await step('bo-nhan', p); await sync();
    expect(await legs(p)).toEqual({ out: [3, 'posted', 10], ':nhan:1': [1, 'posted', 7] });
    expect([1, 2, 3].map((v) => fake.created.get(`${p.transfer_ref}@${v}`))).toEqual([1, 1, 1]);
  });

  it('biên bản mất hàng: không tự đặt mục đích xuất, chặn và nói rõ việc phải làm; bỏ biên bản thì rút', async () => {
    const p = await ship();
    await receive(p, '8'); await settle(p, '2', 'transit_loss'); await sync(2);
    const bb = (await deliveries(T)).find((d) => d.doc_ref === `${p.transfer_ref}:bb:2`)!;
    expect(bb).toMatchObject({ status: 'rejected_blocked', code: 'MAP_LOSS_PURPOSE', sent_count: 0 });
    expect(bb.message).toContain('lập biên bản ở Kế toán');
    expect((await legs(p)).out).toEqual([1, 'posted', 10]);
    await step('bo-nhan', p); await sync();
    expect((await legs(p))[':bb:2']).toEqual([1, 'cancelled', undefined]);
    expect(fake.cancels).toEqual([]);
  });

  it('lần nhận đã bỏ trước khi kịp xếp thì không gửi, kể cả khi mọi sự kiện được phát lại nhiều lần', async () => {
    const p = await ship();
    await receive(p, '10'); await step('bo-nhan', p);
    for (let i = 0; i < 3; i++) {
      await sync(2);
      await q("UPDATE event_deliveries SET status = 'pending', next_at = now() - interval '1 second', done_at = NULL, consumed_at = NULL WHERE consumer = 'kiot.accounting-queue' AND event_id IN (SELECT id FROM event_outbox WHERE subject = $1)", [p.transfer_ref]);
    }
    expect(await legs(p)).toEqual({ out: [1, 'posted', 10] });
    expect([...fake.created.keys()].filter((x) => x.startsWith(p.transfer_ref))).toEqual([`${p.transfer_ref}@1`]);
  });

  it('kho tổng không có chi nhánh: chặn trước khi gửi; phiếu xuất trước khi nối Kế toán thì lần nhận sau cũng không gửi', async () => {
    const p = await ship({ from_kho: KT, lines: [{ line_key: 'a', item_id: X, qty: '1' }] });
    await sync();
    expect((await deliveries(T)).find((d) => d.doc_ref === p.transfer_ref)).toMatchObject({ status: 'rejected_blocked', code: 'MAP_BRANCH_MISSING', sent_count: 0 });
    await q('UPDATE kiot_accounting_shop SET enabled = false WHERE tenant_id = $1', [ID]);
    const old = await ship();
    await pump(T);
    await q('UPDATE kiot_accounting_shop SET enabled = true WHERE tenant_id = $1', [ID]);
    await receive(old, '10'); await sync();
    expect(await legs(old)).toEqual({});
  });

  it('đối soát ngày tính từng đầu phiếu; phiếu đã huỷ không báo lệch', async () => {
    const p = await ship();
    await receive(p, '10'); await sync(2);
    const r = await k.ok(k.goi('ql', 'GET', `/kiot/ke-toan/doi-soat?date=${p.doc_date}`));
    const diff = r.differences as { doc_ref: string; result: string }[];
    expect(diff.filter((d) => d.doc_ref.startsWith(p.transfer_ref) || d.result === 'only_in_ledger')).toEqual([]);
    // còn lại đúng hai việc thật: phiếu kho tổng bị chặn, phiếu xuất trước khi nối
    expect(diff.map((d) => d.result).sort()).toEqual(['not_queued', 'not_queued', 'not_sent']);
  });

  it('một kho chưa được Kiot ghi sổ thì cả phiếu giữ lại, kể cả phiếu xếp lúc còn được ghi', async () => {
    const p = await ship();
    await pump(T);
    const move = (from: string, to: string, facts?: object) => k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/cat-chuyen', { from, to, reason: 'thử P4-3CK', quay: `B${k.RUN}`, ...(facts ? { facts } : {}) }));
    await move('native', 'legacy'); await move('legacy', 'shadow');
    await sync();
    expect((await deliveries(T)).find((d) => d.doc_ref === p.transfer_ref)).toMatchObject({ ledger: 'hold', status: 'not_configured', sent_count: 0 });
    await receive(p, '4'); await sync();
    // Kiot được ghi sổ trở lại: đầu xuất không ở Kế toán thì lần nhận sau đó cũng không gửi lẻ
    await move('shadow', 'frozen'); await move('frozen', 'kiot', { pos_shifts_closed: true, pos_pending_posting: 0, reconciliation_run_id: 'run-p4-3ck' });
    await receive(p, '6'); await sync();
    const leg = async (n: number) => (await deliveries(T)).find((d) => d.doc_ref === `${p.transfer_ref}:nhan:${n}`);
    expect(await leg(1)).toMatchObject({ ledger: 'hold', code: 'CUTOVER_NO_POST', sent_count: 0 });
    expect(await leg(2)).toMatchObject({ ledger: 'hold', code: 'ORIGINAL_ON_HOLD', sent_count: 0 });
  });
});
