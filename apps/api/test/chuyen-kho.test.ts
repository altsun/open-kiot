// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:54 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-KHO — phiếu chuyển kho, HTTP thật trên PostgreSQL. Kỳ vọng lấy từ open-ketoan@e387cf7f4 phieu-chuyen-kho.ts
//   và màn open-pos@104b3075 (khoChuyenKetoan.ts, khoTransfer.ts); tồn đọc thẳng từ kiot_stock_move / kiot_stock_balance.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 930000 + (Date.now() % 9000) * 2, B = A + 1;
let k: Awaited<ReturnType<typeof khung>>, X: string, Y: string;
let K1: string, Q1: string, K2: string, KT: string;
const P = '/kiot/chuyen-kho';
type Ph = { transfer_ref: string; version: number };
const lap = (ten: string, body: object = {}, idem?: string) => k.goi(ten, 'POST', P, { from_kho: K1, to_kho: K2, lines: [{ line_key: 'a', item_id: X, qty: '3' }, { line_key: 'b', item_id: Y, qty: '2' }], ...body }, idem);
const buoc = (ten: string, viec: string, p: Ph, body: object = {}, idem?: string) => k.goi(ten, 'POST', `${P}/${viec}`, { transfer_ref: p.transfer_ref, ...body }, idem);
const xem = (ten: string, p: Ph) => k.goi(ten, 'GET', `${P}/phieu/${p.transfer_ref}`);
/** Tồn từng (kho, hàng): số dư và tổng chuyển động phải khớp. */
const ton = async (kho: string, item: string) => {
  const [r] = await pgq(`SELECT coalesce((SELECT qty_base FROM kiot_stock_balance WHERE tenant_id = $1 AND kho = $2 AND item_id = $3), 0)::float8 AS du,
    coalesce((SELECT sum(qty_base) FROM kiot_stock_move WHERE tenant_id = $1 AND kho = $2 AND item_id = $3), 0)::float8 AS so`, [A, kho, item]);
  expect(r!.du, `${kho} số dư = tổng chuyển động`).toBe(r!.so);
  return r!.du as number;
};
const bonTon = async () => [await ton(K1, X), await ton(K1, Y), await ton(K2, X), await ton(K2, Y)];
const cong = (t: number[], d: number[]) => t.map((x, i) => x + d[i]!);
const suKien = (p: Ph) => pgq('SELECT type, data FROM event_outbox WHERE subject = $1 ORDER BY id', [p.transfer_ref]) as Promise<{ type: string; data: Record<string, unknown> }[]>;
const ma = async (r: ReturnType<typeof lap>) => { const x = await r; return `${x.statusCode} ${/\(([A-Z_]{6,})\)/.exec(x.body)?.[1] ?? [...x.body.matchAll(/"code":"([A-Z_]+)"/g)].at(-1)?.[1] ?? x.body}`; };

beforeAll(async () => {
  k = await khung('kiotck', {
    ql: { tenant: A, role: 'kiot_quan_ly' }, ql2: { tenant: A, role: 'kiot_quan_ly' }, ql1: { tenant: A, role: 'kiot_quan_ly', branchScope: ['CN1'] }, tn: { tenant: A, role: 'kiot_thu_ngan' },
    tn1: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN1'] }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] }, qlb: { tenant: B, role: 'kiot_quan_ly' },
    ngoai: { tenant: A, role: 'kiot_thu_ngan', bo: ['kiot:chuyen-kho-xem', 'kiot:chuyen-kho-lap', 'kiot:chuyen-kho-nhan'] },
  });
  [K1, Q1, K2, KT] = ['K1', 'Q1', 'K2', 'KT'].map((x) => `${x}${k.RUN}`) as [string, string, string, string];
  await k.quay(A, `A${k.RUN}`, K1, 'CN1'); await k.quay(A, `Q${k.RUN}`, Q1, 'CN1'); await k.quay(A, `B${k.RUN}`, K2, 'CN2');
  X = await k.hang('ql', `X${k.RUN}`, K1, '100'); Y = await k.hang('ql', `Y${k.RUN}`, K1, '100');
  await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: KT, lines: [{ item_id: X, counted: '50' }] }));
});
afterAll(() => k?.dong());

describe('L4-CHUYEN-KHO phiếu chuyển kho', () => {
  it('lập ⇒ kho gửi giảm ngay, kho nhận chưa tăng; nhận đủ mới tăng; mỗi bước một sự kiện có ledger, không số tiền', async () => {
    const t = await bonTon(), p = await k.ok(lap('ql', { note: 'bổ sung hàng' }));
    expect(p).toMatchObject({ version: 1, status: 'shipped', status_label: 'Đang chuyển', from_branch: 'CN1', to_branch: 'CN2', total_qty: '5', total_received: '0', total_pending: '5', shipped_by: 'user:ql' });
    expect(p.transfer_no).toMatch(/^CK-\d{4}-\d{4}$/);
    expect(await bonTon()).toEqual(cong(t, [-3, -2, 0, 0]));
    expect(await k.ok(buoc('tn2', 'nhan', p))).toMatchObject({ version: 2, status: 'received', status_label: 'Đã nhận', direction: 'in', total_received: '5', total_pending: '0' });
    expect(await bonTon()).toEqual(cong(t, [-3, -2, 3, 2]));
    const e = await suKien(p);
    expect(e.map((x) => [x.type, x.data.version, x.data.status, x.data.ledger])).toEqual([['kiot.transfer.shipped', 1, 'shipped', 'post'], ['kiot.transfer.received', 2, 'received', 'post']]);
    expect(e[1]!.data).toMatchObject({ transfer_no: p.transfer_no, from_kho: K1, to_kho: K2, receipt: 1, received_lines: [{ line_key: 'a', qty: '3' }, { line_key: 'b', qty: '2' }], lines: [{ item_id: X, unit: 'Chai', qty_base: '3', received: '3', pending: '0' }, { item_id: Y }] });
    expect(JSON.stringify(e)).not.toMatch(/amount|cost|gia_von|account/);
  });

  it('nhận thiếu ⇒ phiếu còn "đang nhận", phần thiếu vẫn trên đường; nhận thừa ⇒ OVER_RECEIPT, tồn không đổi; nhận nốt ⇒ đủ', async () => {
    const t = await bonTon(), p = await k.ok(lap('ql'));
    const n1 = await k.ok(buoc('tn2', 'nhan', p, { lines: [{ line_key: 'a', qty: '1' }, { line_key: 'b', qty: '0' }], note: 'thiếu 2 chai' }));
    expect(n1).toMatchObject({ status: 'receiving', total_received: '1', total_pending: '4', receipts: [{ n: 1, note: 'thiếu 2 chai', cancelled: false, lines: [{ line_key: 'a', qty: '1' }] }] });
    expect(await bonTon()).toEqual(cong(t, [-3, -2, 1, 0]));
    expect(await ma(buoc('tn2', 'nhan', p, { lines: [{ line_key: 'a', qty: '2.0001' }] }))).toBe('400 OVER_RECEIPT');
    expect(await ma(buoc('tn2', 'nhan', p, { lines: [{ line_key: 'a', qty: '0' }, { line_key: 'b', qty: '0' }] }))).toBe('400 NOTHING_RECEIVED');
    expect(await bonTon()).toEqual(cong(t, [-3, -2, 1, 0]));
    expect(await ma(buoc('tn2', 'tu-choi', p))).toBe('409 TRANSFER_STATE');
    expect(await k.ok(buoc('tn2', 'nhan', p))).toMatchObject({ status: 'received', total_pending: '0' });
    expect(await bonTon()).toEqual(cong(t, [-3, -2, 3, 2]));
  });

  it('nhận hai lần không cộng hai: gửi lại cùng khoá trả kết quả cũ; khoá mới ⇒ 409; năm lệnh cùng lúc ⇒ đúng một lệnh được', async () => {
    const t = await bonTon(), p = await k.ok(lap('ql', {}, `lap-${k.RUN}`));
    expect((await k.ok(lap('ql', {}, `lap-${k.RUN}`))).transfer_ref).toBe(p.transfer_ref);
    await k.ok(buoc('tn2', 'nhan', p, {}, `nhan-${k.RUN}`));
    expect(await k.ok(buoc('tn2', 'nhan', p, {}, `nhan-${k.RUN}`))).toMatchObject({ version: 2, total_received: '5' });
    expect(await ma(buoc('tn2', 'nhan', p))).toBe('409 TRANSFER_STATE');
    expect(await bonTon()).toEqual(cong(t, [-3, -2, 3, 2]));
    const q = await k.ok(lap('ql')), kq = await Promise.all([1, 2, 3, 4, 5].map(() => buoc('tn2', 'nhan', q)));
    expect(kq.map((r) => r.statusCode).sort()).toEqual([200, 409, 409, 409, 409]);
    expect(await bonTon()).toEqual(cong(t, [-6, -4, 6, 4]));
    expect((await suKien(q)).filter((e) => e.type === 'kiot.transfer.received')).toHaveLength(1);
  });

  it('nháp chưa đụng tồn, bên nhận chưa thấy và chưa nhận được; người lập hoặc sửa cuối không tự duyệt; thu ngân không duyệt được', async () => {
    const t = await bonTon(), p = await k.ok(lap('tn1', { mode: 'draft' }));
    expect(p).toMatchObject({ version: 1, status: 'draft', status_label: 'Nháp', shipped_by: null, total_pending: '0' });
    expect(await ma(buoc('tn2', 'nhan', p))).toBe('409 TRANSFER_STATE');
    expect((await xem('tn2', p)).statusCode).toBe(403);
    expect((await k.ok(k.goi('tn2', 'GET', `${P}?chi_nhanh=CN2&q=${p.transfer_no}`))).total).toBe(0);
    const sua = (ten: string, version: number) => buoc(ten, 'sua', p, { version, from_kho: K1, to_kho: K2, lines: [{ line_key: 'a', item_id: X, qty: '4' }] });
    expect(await k.ok(sua('ql', 1))).toMatchObject({ version: 2, total_qty: '4', edited_by: 'user:ql', created_by: 'user:tn1' });
    expect(await ma(sua('ql', 1))).toBe('409 VERSION_STALE');
    expect((await buoc('ql', 'duyet-xuat', p)).body).toContain('sửa phiếu gần nhất');
    expect((await buoc('tn1', 'duyet-xuat', p)).statusCode).toBe(403);
    expect(await suKien(p)).toEqual([]);
    expect(await bonTon()).toEqual(t);
    expect(await k.ok(buoc('ql2', 'duyet-xuat', p))).toMatchObject({ version: 3, status: 'shipped', shipped_by: 'user:ql2' });
    expect(await ma(buoc('ql2', 'duyet-xuat', p))).toBe('409 TRANSFER_STATE');
    expect(await ma(sua('ql', 3))).toBe('409 TRANSFER_STATE');
    expect(await bonTon()).toEqual(cong(t, [-4, 0, 0, 0]));
    const tu = await k.ok(lap('ql', { mode: 'draft' }));
    expect((await buoc('ql', 'duyet-xuat', tu)).body).toContain('người lập');
  });

  it('thu ngân xuất thẳng sang chi nhánh khác ⇒ 403; cùng chi nhánh (kho bán sang kho quà) ⇒ xuất và nhận luôn', async () => {
    const r = await lap('tn1');
    expect([r.statusCode, r.body.includes('Duyệt xuất')]).toEqual([403, true]);
    const x = await ton(K1, X), p = await k.ok(lap('tn1', { to_kho: Q1, lines: [{ line_key: 'a', item_id: X, qty: '2' }] }));
    expect(p).toMatchObject({ status: 'received', version: 2, from_branch: 'CN1', to_branch: 'CN1', total_received: '2' });
    expect([await ton(K1, X), await ton(Q1, X)]).toEqual([x - 2, 2]);
    expect((await suKien(p)).map((e) => e.type)).toEqual(['kiot.transfer.shipped', 'kiot.transfer.received']);
  });

  it('sai chi nhánh: bên gửi không nhận thay, bên nhận không huỷ, lập từ kho chi nhánh khác ⇒ 403; cửa hàng khác không thấy phiếu', async () => {
    const t = await bonTon(), p = await k.ok(lap('ql1'));
    expect(await ma(buoc('tn1', 'nhan', p))).toBe('403 BRANCH_OUT_OF_SCOPE');
    expect(await ma(buoc('tn1', 'tu-choi', p))).toBe('403 BRANCH_OUT_OF_SCOPE');
    expect((await buoc('tn2', 'huy', p)).statusCode).toBe(403);
    expect(await ma(lap('tn2'))).toBe('403 BRANCH_OUT_OF_SCOPE');
    expect((await lap('ngoai')).statusCode).toBe(403);
    expect((await buoc('qlb', 'nhan', p)).statusCode).toBe(404);
    expect((await xem('qlb', p)).statusCode).toBe(404);
    expect((await k.ok(xem('tn2', p))).status_label).toBe('Chờ nhận');
    expect((await k.ok(xem('tn1', p))).status_label).toBe('Đang chuyển');
    expect(await bonTon()).toEqual(cong(t, [-3, -2, 0, 0]));
  });

  it('kho tổng (không quầy nào): người giới hạn chi nhánh không lập từ đó, chi nhánh nhận vẫn nhận được', async () => {
    const lines = [{ line_key: 'a', item_id: X, qty: '5' }];
    expect(await ma(lap('ql1', { from_kho: KT, to_kho: K1, lines }))).toBe('403 BRANCH_OUT_OF_SCOPE');
    const p = await k.ok(lap('ql', { from_kho: KT, to_kho: K1, lines }));
    expect(p).toMatchObject({ from_branch: null, to_branch: 'CN1', status: 'shipped' });
    expect((await xem('tn2', p)).statusCode).toBe(403);
    const x = await ton(K1, X);
    await k.ok(buoc('tn1', 'nhan', p));
    expect([await ton(KT, X), await ton(K1, X)]).toEqual([45, x + 5]);
  });

  it('từ chối ⇒ hàng về lại kho gửi; huỷ phiếu đã nhận ⇒ đảo cả hai đầu; phiếu đã đóng không làm gì được nữa', async () => {
    const t = await bonTon(), p = await k.ok(lap('ql')), q = await k.ok(lap('ql'));
    expect(await k.ok(buoc('tn2', 'tu-choi', p, { reason: 'giao nhầm' }))).toMatchObject({ status: 'rejected', status_label: 'Bị từ chối', close_reason: 'giao nhầm', total_pending: '0' });
    await k.ok(buoc('tn2', 'nhan', q, { lines: [{ line_key: 'a', qty: '1' }] }));
    await k.ok(buoc('tn2', 'nhan', q));
    expect((await buoc('tn', 'huy', q)).statusCode).toBe(403);
    expect(await k.ok(buoc('ql1', 'huy', q, { reason: 'nhập sai' }))).toMatchObject({ status: 'cancelled', total_received: '0', total_pending: '0', receipts: [{ cancelled: true }, { cancelled: true }] });
    expect(await bonTon()).toEqual(t);
    for (const x of [p, q]) for (const v of ['nhan', 'bo-nhan', 'tu-choi', 'huy', 'duyet-xuat']) expect(await ma(buoc('ql', v, x)), v).toBe('409 TRANSFER_STATE');
    expect(await bonTon()).toEqual(t);
    expect((await suKien(q)).map((e) => e.type.split('.')[2])).toEqual(['shipped', 'received', 'received', 'cancelled']);
  });

  it('bỏ nhận chỉ gỡ lần cuối, nhận lại mang số thứ tự mới', async () => {
    const t = await bonTon(), p = await k.ok(lap('ql'));
    await k.ok(buoc('tn2', 'nhan', p, { lines: [{ line_key: 'a', qty: '1' }, { line_key: 'b', qty: '0' }] }));
    await k.ok(buoc('tn2', 'nhan', p));
    expect(await k.ok(buoc('tn2', 'bo-nhan', p))).toMatchObject({ status: 'receiving', total_received: '1' });
    expect(await bonTon()).toEqual(cong(t, [-3, -2, 1, 0]));
    const r = await k.ok(buoc('tn2', 'nhan', p));
    expect(r.receipts.map((x: { n: number; cancelled: boolean }) => [x.n, x.cancelled])).toEqual([[1, false], [2, true], [3, false]]);
    await k.ok(buoc('tn2', 'bo-nhan', p));
    expect((await k.ok(buoc('tn2', 'bo-nhan', p))).status).toBe('shipped');
    expect(await ma(buoc('tn2', 'bo-nhan', p))).toBe('409 TRANSFER_STATE');
    expect(await bonTon()).toEqual(cong(t, [-3, -2, 0, 0]));
  });

  it('dữ liệu sai ⇒ 400 / 404 và không phiếu, không chuyển động nào', async () => {
    const dem = async () => (await pgq('SELECT (SELECT count(*) FROM kiot_chuyen_kho WHERE tenant_id = $1)::int AS p, (SELECT count(*) FROM kiot_stock_move WHERE tenant_id = $1)::int AS m', [A]))[0];
    const truoc = await dem(), d = (x: object) => ({ lines: [{ line_key: 'a', item_id: X, qty: '1', ...x }] });
    expect(await ma(lap('ql', { to_kho: K1 }))).toBe('400 SAME_KHO');
    expect(await ma(lap('ql', d({ qty: '0' })))).toBe('400 QTY_INVALID');
    expect(await ma(lap('ql', d({ item_id: '0'.repeat(26) })))).toBe('400 ITEM_UNKNOWN');
    expect(await ma(lap('ql', { lines: [...d({}).lines, ...d({}).lines] }))).toBe('400 LINE_DUPLICATE');
    expect(await ma(lap('ql', { from_branch: 'CN2' }))).toBe('400 KHO_BRANCH_MISMATCH');
    expect((await lap('ql', { to_kho: 'KHONGCO' })).statusCode).toBe(404);
    expect((await lap('ql', d({ qty: '1.00001' }))).statusCode).toBe(400);
    expect(await dem()).toEqual(truoc);
  });

  it('danh sách: phiếu đi và về đếm theo chi nhánh đang xem, lọc hướng, trạng thái, chữ', async () => {
    const p = await k.ok(lap('ql', { note: 'tìm-tôi' }));
    const ds = async (ten: string, cn: string, q = '') => k.ok(k.goi(ten, 'GET', `${P}?chi_nhanh=${cn}${q}`));
    const ve = await ds('tn2', 'CN2', '&q=t%C3%ACm-t%C3%B4i'), di = await ds('tn1', 'CN1', '&q=t%C3%ACm-t%C3%B4i&direction=out&status=pending');
    expect(ve.items).toEqual([expect.objectContaining({ transfer_ref: p.transfer_ref, direction: 'in', status_label: 'Chờ nhận', line_count: 2, total_qty: '5', can_receive: true, can_reject: true })]);
    expect(di.items).toEqual([expect.objectContaining({ transfer_ref: p.transfer_ref, direction: 'out', status_label: 'Đang chuyển', can_receive: false })]);
    const [a, b] = [await ds('tn1', 'CN1'), await ds('tn2', 'CN2')];
    expect(b.summary.in_pending).toBeGreaterThan(0);
    expect(b.summary.out_total).toBe(0);
    expect(a.summary.out_total).toBeGreaterThan(b.summary.in_total - 1);
    expect((await ds('tn2', 'CN2', '&status=approved')).items.every((r: { status: string }) => r.status === 'received')).toBe(true);
    expect((await k.goi('tn2', 'GET', `${P}?chi_nhanh=CN1`)).statusCode).toBe(403);
  });
});
