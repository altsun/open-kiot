// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:44 PM Johnny Chu - Chu Hoàng Anh] P4-3XK — phiếu xuất điều chỉnh và lần kiểm kê tới cửa nạp Kế toán. PostgreSQL và HTTP thật, đầu Kế toán GIẢ.
//   Khuôn mong đợi chép tay từ open-ketoan@11cc2b1e0: modules/xuat-dieu-chinh/api/domain/phieu.ts:152-165 và apps/api/src/phan-he/kho/kiem-ke.ts:230-251.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { EXPORT_REASONS } from '@open-kiot/retail-kernel';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, pump, q, skipWait } from './gia-lap/cua-hang.js';
import { khung } from './quy-khung.js';

const ID = 1_870_000 + (Date.now() % 9000), T = String(ID);
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, fake: FakeKetoan, KHO = '', A = '', B = '';
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
const xuat = (reason_code: string, lines: [string, string][], them: Row = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/xuat-dieu-chinh', { chi_nhanh: 'CN1', reason_code, lines: lines.map(([item_id, qty], i) => ({ line_key: String(i + 1), item_id, qty })), ...them }));
const huy = (issue_ref: string) => k.ok(k.goi('ql', 'POST', '/kiot/xuat-dieu-chinh/huy', { issue_ref, reason: 'Lập nhầm' }));
const dem = async (kho: string, lines: Row[]): Promise<string> => (await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho, lines }))).count_id;
const send = async (n = 2) => { for (let i = 0; i < n; i++) { await skipWait(T); await deliver(T); } };
const sync = async () => { await pump(T); await send(); };
const rows = async (ref: string) => (await deliveries(T)).filter((d) => d.doc_ref === ref);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  k = await khung('kiotkdc', { ql: { tenant: ID, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua', 'kiot:ke-toan-xem', 'kiot:ke-toan-gui'] } });
  KHO = `K${k.RUN}`;
  await k.quay(ID, `DC${k.RUN}`, KHO, 'CN1');
  A = await k.hang('ql', `AO${k.RUN}`, KHO, '100');
  B = await k.hang('ql', `MU${k.RUN}`, KHO, '100');
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  await pump(T);
  await connect(T, fake.url, 'kt_dieu_chinh_kho_00000000000000');
});
afterAll(async () => { await k?.dong(); await fake?.stop(); });
beforeEach(() => fake.reset());

describe('phiếu xuất điều chỉnh sang Kế toán', () => {
  it('đúng khuôn BH06: giảm kho, giá trị 0, lý do kèm mục đích xuất, đúng một lần; huỷ phiếu thì huỷ chứng từ', async () => {
    const p = await xuat('XHH01', [[A, '3'], [B, '2']], { note: 'Hỏng khi vận chuyển' }); await sync(); await sync();
    const [d, ...rest] = await rows(p.issue_ref);
    expect([d, rest]).toMatchObject([{ status: 'posted', version: 1, sent_count: 1, doc_type: 'stock_adjustment', doc_no: p.issue_no }, []]);
    expect(d!.payload).toMatchObject({ docType: 'stock_adjustment', direction: 'decrease', docKey: p.issue_ref, docNo: p.issue_no, docDate: today(), branchCode: 'CN1', reasonCode: 'XHH01', purposeCode: 'HUY',
      lines: [{ lineKey: '1', sku: `AO${k.RUN}`, qty: 3, amount: 0, warehouseCode: KHO }, { lineKey: '2', sku: `MU${k.RUN}`, qty: 2, amount: 0, warehouseCode: KHO }], totals: { total: 0 } });
    expect(JSON.stringify(d!.payload)).not.toContain('lotNo');
    await huy(p.issue_ref); await sync();
    expect((await rows(p.issue_ref)).map((x) => x.status)).toEqual(['cancelled']);
    expect(fake.cancels).toEqual([p.issue_ref]);
  });
  it('huỷ trước khi gửi: không gửi gì sang', async () => {
    const p = await xuat('XSD1', [[A, '1']]); await huy(p.issue_ref); await sync();
    expect(await rows(p.issue_ref)).toMatchObject([{ status: 'cancelled', code: 'VOIDED_BEFORE_SEND', sent_count: 0 }]);
    expect(fake.docs.has(p.issue_ref)).toBe(false);
  });
  it('lý do Kế toán chưa có mục đích xuất: chặn chờ người, không đoán; xuất kiểm kê thì gửi không kèm mục đích', async () => {
    const la = await xuat('XTA', [[A, '1']]), kk = await xuat('XKK', [[A, '1']]); await sync();
    expect(await rows(la.issue_ref)).toMatchObject([{ status: 'rejected_blocked', code: 'MAP_PURPOSE_UNKNOWN', sent_count: 0 }]);
    const [d] = await rows(kk.issue_ref);
    expect(d).toMatchObject({ status: 'posted', payload: { reasonCode: 'XKK' } });
    expect(d!.payload).not.toHaveProperty('purposeCode');
    const { PURPOSE_OF_REASON } = await import('../src/ke-toan/dieu-chinh-kho.js'); // nạp muộn: khung phải đặt DATABASE_URL trước
    expect(Object.keys(PURPOSE_OF_REASON).filter((c) => !EXPORT_REASONS.some(([x]) => x === c))).toEqual([]); // không có mã lạ, sai hoa thường
  });
  // [2026-12-27 06:21 PM Johnny Chu - Chu Hoàng Anh] P4-3XKT — đọc qua đúng địa chỉ mà màn "Gửi Kế toán" đọc
  it('8 lý do nhập tay: không phiếu nào sang Kế toán, màn hàng đợi nói rõ phải nhập tay; gửi lại vẫn chặn', async () => {
    const TAY = ['CPMAR', 'XTA', 'XTA1.2', 'XTA_64113', 'XTA_642', 'XDT_642', 'XHH03', 'XDC'];
    const { PURPOSE_OF_REASON } = await import('../src/ke-toan/dieu-chinh-kho.js');
    expect(EXPORT_REASONS.map(([c]) => c as string).filter((c) => !PURPOSE_OF_REASON[c] && c !== 'XKK').sort()).toEqual([...TAY].sort());
    const made: Row[] = []; for (const r of TAY) made.push(await xuat(r, [[A, '1']]));
    await sync();
    const shown = async () => { const items = (await k.ok(k.goi('ql', 'GET', '/kiot/chung-tu-ke-toan?limit=100'))).data as Row[]; return made.map((p) => items.find((x) => x.doc_ref === p.issue_ref)); };
    const want = TAY.map((r) => expect.objectContaining({ status: 'rejected_blocked', error_code: 'MAP_PURPOSE_UNKNOWN', message: expect.stringMatching(new RegExp(`^Lý do ${r.replace('.', '\\.')} .*phải nhập tay phiếu này ở Kế toán`)) }));
    expect(await shown()).toEqual(want);
    await k.ok(k.goi('ql', 'POST', '/kiot/ke-toan/gui-lai', { doc_refs: made.map((p) => p.issue_ref) })); await sync();
    expect(await shown()).toEqual(want);
    expect(made.filter((p) => fake.docs.has(p.issue_ref))).toEqual([]);
    for (const p of made) await huy(p.issue_ref); await sync(); // huỷ phiếu thì hết việc phải nhập tay
    expect((await shown()).map((x) => x!.status)).toEqual(TAY.map(() => 'cancelled'));
  });
});

describe('kiểm kê sang Kế toán', () => {
  it('chỉ gửi phần chênh có dấu; tồn đầu kỳ và mặt hàng không lệch thì không; đối soát ngày khớp', async () => {
    const C = await k.hang('ql', `QU${k.RUN}`, KHO, '50'); // lần đếm đầu: tồn đầu kỳ
    const ton = async (i: string) => Number((await q<{ n: string }>('SELECT qty_base::text AS n FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2 AND kho = $3', [T, i, KHO]))[0]!.n);
    const [a, b] = [await ton(A), await ton(B)], ref = await dem(KHO, [{ item_id: A, counted: String(a - 4) }, { item_id: B, counted: String(b + 2) }, { item_id: C, counted: '50' }]);
    await sync(); await sync();
    const all = (await deliveries(T)).filter((d) => d.doc_ref.startsWith('kiot.kiem-ke:'));
    expect(all.map((d) => [d.doc_ref, d.status, d.sent_count])).toEqual([[ref, 'posted', 1]]);
    expect(all[0]!.payload).toMatchObject({ docType: 'stock_adjustment', direction: 'mixed', docKey: ref, branchCode: 'CN1', docDate: today(), totals: { total: 0 } });
    expect((all[0]!.payload!.lines as Row[]).map((l) => [l.sku, l.qty, l.amount, l.warehouseCode]).sort()).toEqual([[`AO${k.RUN}`, -4, 0, KHO], [`MU${k.RUN}`, 2, 0, KHO]]);
    expect(all[0]!.payload).not.toHaveProperty('purposeCode');
    const day = await k.ok(k.goi('ql', 'GET', `/kiot/ke-toan/doi-soat?date=${today()}`));
    expect(day.differences.map((d: Row) => d.result)).toEqual(['not_sent']); // chỉ còn phiếu lý do XTA bị chặn ở trên
    expect(day.sale_total).toBe('0');
  });
  it('đếm theo lô: mỗi lô một dòng, phần không lô một dòng, tổng đúng bằng phần chênh', async () => {
    const D = await k.hang('ql', `KE${k.RUN}`, KHO, '10');
    const ref = await dem(KHO, [{ item_id: D, counted: '9', lots: [{ lot_no: 'L1', exp_date: '2027-06-30', qty: '6' }, { lot_no: 'L2', qty: '1' }] }]); await sync();
    const [d] = await rows(ref), lines = d!.payload!.lines as Row[];
    expect(lines.map((l) => [l.lineKey, l.qty, l.lotNo, l.expDate])).toEqual([[D, -8, undefined, undefined], [`${D}~2`, 6, 'L1', '2027-06-30'], [`${D}~3`, 1, 'L2', undefined]]);
  });
  it('kho không rõ thuộc chi nhánh nào thì chặn chờ người; Open POS đang ghi thì giữ lại', async () => {
    const chung = `C${k.RUN}`; await k.quay(ID, `C1${k.RUN}`, chung, 'CN1'); await k.quay(ID, `C2${k.RUN}`, chung, 'CN2');
    const E = await k.hang('ql', `CH${k.RUN}`, chung, '10'), F = await k.hang('ql', `TG${k.RUN}`, `T${k.RUN}`, '10');
    const x = await dem(chung, [{ item_id: E, counted: '9' }]), y = await dem(`T${k.RUN}`, [{ item_id: F, counted: '9' }]); await sync();
    expect(await rows(x)).toMatchObject([{ status: 'rejected_blocked', code: 'MAP_BRANCH_AMBIGUOUS', sent_count: 0 }]);
    expect(await rows(y)).toMatchObject([{ status: 'rejected_blocked', code: 'MAP_BRANCH_MISSING', sent_count: 0 }]);
    for (const [from, to] of [['native', 'legacy'], ['legacy', 'shadow']]) await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/cat-chuyen', { from, to, quay: `DC${k.RUN}`, reason: 'thử P4-3XK' }));
    const z = await dem(KHO, [{ item_id: A, counted: '77' }]); await pump(T);
    expect(await rows(z)).toMatchObject([{ ledger: 'hold', code: 'CUTOVER_NO_POST', sent_count: 0 }]);
  });
});
