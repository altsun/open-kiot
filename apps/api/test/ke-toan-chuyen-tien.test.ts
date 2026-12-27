// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:11 PM Johnny Chu - Chu Hoàng Anh] P4-3CT — phiếu chuyển tiền từ API lập phiếu tới cửa nạp Kế toán. PostgreSQL và HTTP thật, đầu Kế toán GIẢ.
//   Khuôn mong đợi chép tay từ open-pos@104b3075:react/src/features/quy/ketoanQuy.ts:171-187 (chứng từ máy bán đang gửi).
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, pump, q, skipWait } from './gia-lap/cua-hang.js';
import { khung } from './quy-khung.js';

const ID = 1_800_000 + (Date.now() % 9000), T = String(ID);
let k: Awaited<ReturnType<typeof khung>>, fake: FakeKetoan;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
const DM = { branch: [{ code: 'CN1', name: 'Một' }, { code: 'HO', name: 'Văn phòng' }], bank: [{ code: 'VCB', name: 'VCB 001' }, { code: 'ACB', name: 'ACB 002' }] };
interface Phieu { transfer_ref: string; transfer_no: string; version: number; transfer_date: string }
const lap = (body: object = {}): Promise<Phieu> => k.ok(k.goi('ql', 'POST', '/kiot/quy/chuyen-tien', { from_code: 'CN1', to_code: 'HO', to_bank: 'VCB', amount: '500000', shift: 'Ca 1', description: 'Nộp tiền doanh số', ...body }));
const sua = (p: Phieu, body: object): Promise<Phieu> => k.ok(k.goi('ql', 'POST', '/kiot/quy/chuyen-tien/sua', { transfer_ref: p.transfer_ref, version: p.version, to_code: 'HO', to_bank: 'VCB', amount: '500000', description: 'Nộp tiền doanh số', ...body }));
const send = async () => { await skipWait(T); await deliver(T); };
const sync = async () => { await pump(T); await send(); };
const rows = async (ref: string) => (await deliveries(T)).filter((d) => d.doc_ref === ref);
const brief = async (ref: string) => (await rows(ref)).map((d) => [d.version, d.status, d.code]);
const events = (ref: string) => q<{ id: string }>("SELECT o.id FROM event_outbox o WHERE o.subject = $1 AND o.type = 'kiot.cash-transfer.sent' ORDER BY o.seq", [ref]);
const redeliver = (ids: string[]) => q(`UPDATE event_deliveries SET status = 'pending', next_at = now() - interval '1 second', done_at = NULL, consumed_at = NULL WHERE consumer = 'kiot.accounting-queue' AND event_id = ANY($1::uuid[])`, [ids]);
const cutover = (from: string, to: string, facts?: object) => k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/cat-chuyen', { from, to, reason: 'thử P4-3CT', ...(facts ? { facts } : {}) }));

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  k = await khung('kiotkct', { ql: { tenant: ID, role: 'kiot_quan_ly', them: ['kiot:quy-ke-toan', 'kiot:cau-hinh-sua', 'kiot:ke-toan-xem', 'kiot:ke-toan-gui'] } });
  await k.quay(ID, `CA${k.RUN}`, `K${k.RUN}`, 'CN1');
  await k.ok(k.goi('ql', 'PUT', '/kiot/quy/danh-muc', DM));
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  await connect(T, fake.url, 'kt_chuyen_tien_000');
});
afterAll(async () => { await k?.dong(); await fake?.stop(); });
beforeEach(() => fake.reset());

describe('phiếu chuyển tiền sang Kế toán', () => {
  it('nộp ngân hàng: đúng nội dung máy bán OpenPOS gửi, bên nhận chờ xác nhận; màn hàng đợi hiện số phiếu', async () => {
    const p = await lap();
    await sync();
    const [d] = await rows(p.transfer_ref);
    expect(d).toMatchObject({ doc_type: 'cash_transfer', status: 'posted', sent_count: 1 });
    expect(d!.payload).toEqual({ docType: 'cash_transfer', docKey: p.transfer_ref, version: 1, docNo: p.transfer_no, docDate: p.transfer_date, branchCode: 'CN1', toBranchCode: 'HO', fromMethodCode: 'TM', toMethodCode: 'CK', toBankCode: 'VCB',
      reasonCode: 'CPCT', toReasonCode: 'TPCT', description: 'Nộp tiền doanh số (Ca 1)', status: 'sent', sourceSystem: 'kiot', internalOnly: false, totals: { total: 500000 },
      sourceRef: { type: 'kiot.cash-transfer', id: p.transfer_ref.split(':')[1], label: p.transfer_no, version: 1 } });
    const list = await k.ok(k.goi('ql', 'GET', '/kiot/ke-toan/hang-doi'));
    expect(list.items[0]).toMatchObject({ doc_no: p.transfer_no, doc_type: 'cash_transfer' });
    const screen = await k.goi('ql', 'GET', '/kiot/chung-tu-ke-toan');
    expect(screen.body).toContain(p.transfer_no);
  });

  it('rút ngân hàng về tiền mặt: hình thức mỗi phía theo có chọn ngân hàng hay không', async () => {
    const p = await lap({ from_bank: 'ACB', to_bank: '', description: '' });
    await sync();
    const doc = (await rows(p.transfer_ref))[0]!.payload;
    expect(doc).toMatchObject({ fromMethodCode: 'CK', fromBankCode: 'ACB', toMethodCode: 'TM', description: '(Ca 1)' });
    expect(doc).not.toHaveProperty('toBankCode');
  });

  it('sửa sau khi đã gửi: bản 2 cùng mã thay bản 1; sự kiện giao lặp không sinh việc nữa', async () => {
    const p = await lap();
    await sync();
    const p2 = await sua(p, { amount: '700000' });
    await sync();
    await redeliver((await events(p.transfer_ref)).map((e) => e.id));
    await sync();
    expect(await brief(p.transfer_ref)).toEqual([[1, 'cancelled', 'SUPERSEDED'], [2, 'posted', '']]);
    expect(p2.version).toBe(2);
    expect(fake.docs.get(p.transfer_ref)).toMatchObject({ version: 2, total: 700000 });
    expect([1, 2].map((v) => fake.created.get(`${p.transfer_ref}@${v}`))).toEqual([1, 1]);
  });

  it('sửa khi bản 1 còn chờ gửi: chỉ bản mới tới Kế toán; sự kiện bản 1 tới sau bản 2 thì bỏ', async () => {
    const p = await lap();
    await pump(T);
    await sua(p, { amount: '700000' });
    await sync();
    expect(fake.created.has(`${p.transfer_ref}@1`)).toBe(false);
    expect(fake.docs.get(p.transfer_ref)).toMatchObject({ total: 700000 });

    const r = await lap();
    await sua(r, { amount: '900000' });
    await pump(T);
    const [e1, e2] = await events(r.transfer_ref);
    await q('DELETE FROM kiot_accounting_delivery WHERE tenant_id = $1 AND doc_ref = $2', [ID, r.transfer_ref]); // làm lại từ đầu, đảo thứ tự
    for (const e of [e2!, e1!]) { await redeliver([e.id]); await sync(); }
    expect((await rows(r.transfer_ref)).map((d) => [d.status, d.payload?.totals])).toEqual([['posted', { total: 900000 }]]);
  });

  it('mỗi bản gửi đúng nội dung của bản đó, dù phiếu đã sửa tiếp trước lúc gửi', async () => {
    const p = await lap();
    await pump(T);
    await sua(p, { amount: '700000' }); // sự kiện bản 2 chưa được xử lý
    await send();
    expect((await rows(p.transfer_ref)).map((d) => [d.version, d.payload?.totals])).toEqual([[1, { total: 500000 }]]);
    await sync();
    expect(fake.docs.get(p.transfer_ref)).toMatchObject({ version: 2, total: 700000 });
  });

  it('Kế toán từ chối: chờ người sửa; sửa phiếu thì bản mới tự đi, đối soát ngày tính cả phiếu', async () => {
    fake.unknownBranch = 'CN1';
    const p = await lap();
    await sync();
    expect(await brief(p.transfer_ref)).toMatchObject([[1, 'rejected_blocked', 'VALIDATION_ERROR']]);
    fake.unknownBranch = '';
    await sua(p, { amount: '600000' });
    await sync();
    expect((await rows(p.transfer_ref)).map((d) => d.status)).toEqual(['cancelled', 'posted']);
    const r = await k.ok(k.goi('ql', 'GET', `/kiot/ke-toan/doi-soat?date=${p.transfer_date}`));
    expect(r).toMatchObject({ ok: true, differences: [] });
    expect(r.transfer_total).toBe(r.posted_transfer_total);
    expect(Number(r.transfer_total)).toBeGreaterThanOrEqual(600000);
  });

  it('cửa hàng chưa được Kiot ghi sổ: phiếu giữ lại; bản sửa của nó cũng không gửi bù khi chuyển sang Kiot', async () => {
    const live = await lap();
    await pump(T);
    await cutover('native', 'legacy'); await cutover('legacy', 'shadow');
    await send(); // xếp lúc còn ghi sổ, tới lúc gửi thì không
    expect((await rows(live.transfer_ref))[0]).toMatchObject({ ledger: 'hold', code: 'CUTOVER_NO_POST', sent_count: 0 });
    const p = await lap();
    await pump(T); // giữ lại ngay khi xếp, không đợi tới lúc gửi
    expect((await rows(p.transfer_ref))[0]).toMatchObject({ ledger: 'hold', status: 'not_configured' });
    await send();
    await cutover('shadow', 'frozen');
    await cutover('frozen', 'kiot', { pos_shifts_closed: true, pos_pending_posting: 0, reconciliation_run_id: 'run-p4-3ct' });
    await sua(p, { amount: '700000' });
    await sync();
    expect((await rows(p.transfer_ref)).map((d) => [d.version, d.ledger, d.sent_count])).toEqual([[1, 'hold', 0], [2, 'hold', 0]]);
    expect(fake.docs.has(p.transfer_ref)).toBe(false);
  });
});
