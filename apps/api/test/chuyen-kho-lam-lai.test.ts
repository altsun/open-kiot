// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 02:20 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-LAI — phiếu chuyển kho quay lại chờ duyệt, khôi phục phiếu bị từ chối, huỷ hết đề nghị chờ. HTTP thật trên PostgreSQL; mọi hàng đều có lô để đếm cả từng lô.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 2_070_000 + (Date.now() % 9000), P = '/kiot/chuyen-kho', D = '/kiot/de-nghi-chuyen';
type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let k: Awaited<ReturnType<typeof khung>>, K1 = '', K2 = '', X = '', Y = '';
const buoc = (ten: string, viec: string, ref: string, body: O = {}) => k.goi(ten, 'POST', `${P}/${viec}`, { transfer_ref: ref, ...body });
const lap = async (qty = '4', body: O = {}): Promise<O> => k.ok(k.goi('ql', 'POST', P, { from_kho: K1, to_kho: K2, lines: [{ line_key: 'a', item_id: X, qty }], ...body }));
const ma = async (r: ReturnType<typeof buoc>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code ?? x.json().error?.code]; };
const du = async (item = X) => { const m = Object.fromEntries((await pgq('SELECT kho, qty_base::float8 AS q FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2', [A, item])).map((r) => [r.kho, r.q]));
  const s = Object.fromEntries((await pgq('SELECT kho, sum(qty_base)::float8 AS q FROM kiot_stock_move WHERE tenant_id = $1 AND item_id = $2 GROUP BY kho', [A, item])).map((r) => [r.kho, r.q]));
  for (const x of [K1, K2]) expect(m[x] ?? 0, `${x} số dư = tổng chuyển động`).toBe(s[x] ?? 0);
  return [m[K1] ?? 0, m[K2] ?? 0]; };
const lo = async (item = X) => Object.fromEntries((await pgq('SELECT m.kho || \':\' || l.lot_no AS k, sum(m.qty_base)::float8 AS q FROM kiot_lot_move m JOIN kiot_lot l ON l.id = m.lot_id WHERE m.tenant_id = $1 AND m.item_id = $2 GROUP BY 1 HAVING sum(m.qty_base) <> 0 ORDER BY 1', [A, item])).map((r) => [String(r.k).replace(k.RUN, ''), r.q]));
const suKien = async (ref: string) => (await pgq('SELECT type, data FROM event_outbox WHERE subject = $1 ORDER BY id', [ref])).map((e) => [String(e.type).split('.')[2], (e.data as O).dot]);
const dem = (item: string, kho: string, counted: string, lots: O[]) => k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho, lines: [{ item_id: item, counted, lots }] }));

beforeAll(async () => {
  const q = { tenant: A, role: 'kiot_quan_ly' as const }, t = { tenant: A, role: 'kiot_thu_ngan' as const };
  k = await khung('kiotcl', { ql: q, qlb: q, ql1: { ...q, branchScope: ['CN1'] }, ql2: { ...q, branchScope: ['CN2'] }, tn1: { ...t, branchScope: ['CN1'] }, tn2: { ...t, branchScope: ['CN2'] } });
  [K1, K2] = [`K1${k.RUN}`, `K2${k.RUN}`]; await k.quay(A, `A${k.RUN}`, K1, 'CN1'); await k.quay(A, `B${k.RUN}`, K2, 'CN2');
  X = await k.hang('ql', `X${k.RUN}`, K1, '0'); Y = await k.hang('ql', `Y${k.RUN}`, K1, '0');
  for (const i of [X, Y]) await dem(i, K1, '10', [{ lot_no: 'A', exp_date: day(10), qty: '5' }, { lot_no: 'B', exp_date: day(20), qty: '5' }]);
});
afterAll(() => k?.dong());

describe('L4-CHUYEN-LAI', () => {
  it('quay lại chờ duyệt: hàng về đủ lô ở kho gửi, phiếu thành nháp sửa được; người khác duyệt xuất lại, nhận đủ; mỗi đợt một mã chuyển động', async () => {
    const p = await lap('6'), r = p.transfer_ref; expect([await du(), await lo()]).toEqual([[4, 0], { 'K1:B': 4 }]);
    expect([await ma(buoc('tn1', 'bo-xuat', r)), await ma(buoc('ql2', 'bo-xuat', r))]).toEqual([[403, 'FORBIDDEN'], [403, 'FORBIDDEN']]);
    await k.ok(buoc('tn2', 'nhan', r, { lines: [{ line_key: 'a', qty: '2' }] }));
    expect(await ma(buoc('ql1', 'bo-xuat', r))).toEqual([409, 'TRANSFER_STATE']); // còn lần nhận hiệu lực
    await k.ok(buoc('tn2', 'bo-nhan', r));
    expect(await k.ok(buoc('ql1', 'bo-xuat', r))).toMatchObject({ status: 'draft', dot: 2, shipped_by: null, total_received: '0' });
    expect([await du(), await lo()]).toEqual([[10, 0], { 'K1:A': 5, 'K1:B': 5 }]);
    expect(await ma(buoc('tn2', 'nhan', r))).toEqual([409, 'TRANSFER_STATE']);
    const s = await k.ok(buoc('ql1', 'sua', r, { version: 4, from_kho: K1, to_kho: K2, lines: [{ line_key: 'a', item_id: Y, qty: '3' }, { line_key: 'b', item_id: X, qty: '2' }] }));
    expect(s.receipts).toMatchObject([{ n: 1, cancelled: true }]); // lần nhận đã bỏ của đợt trước vẫn còn vết
    expect((await buoc('ql', 'duyet-xuat', r)).statusCode).toBe(403); // người lập vẫn không tự duyệt
    await k.ok(buoc('qlb', 'duyet-xuat', r)); expect([await du(), await du(Y)]).toEqual([[8, 0], [7, 0]]);
    expect(await k.ok(buoc('tn2', 'nhan', r))).toMatchObject({ status: 'received', total_received: '5' }); expect([await du(), await du(Y)]).toEqual([[8, 2], [7, 3]]);
    expect(await suKien(r)).toEqual([['shipped', 1], ['received', 1], ['unreceived', 1], ['unshipped', 2], ['shipped', 2], ['received', 2]]);
    await k.ok(buoc('ql1', 'huy', r)); expect([await du(), await lo(), await du(Y), await lo(Y)]).toEqual([[10, 0], { 'K1:A': 5, 'K1:B': 5 }, [10, 0], { 'K1:A': 5, 'K1:B': 5 }]);
    expect(await ma(buoc('ql1', 'bo-xuat', r))).toEqual([409, 'TRANSFER_STATE']);
  });

  it('khôi phục phiếu bị từ chối: kho gửi trừ lại đúng lô, bên nhận có đủ hàng; chỉ bên nhận có quyền huỷ phiếu làm được; kho gửi thiếu tồn thì không ghi gì', async () => {
    const r = (await lap('6')).transfer_ref; await k.ok(buoc('tn2', 'tu-choi', r, { reason: 'nhầm hàng' })); expect(await du()).toEqual([10, 0]);
    expect([await ma(buoc('tn2', 'khoi-phuc', r)), await ma(buoc('ql1', 'khoi-phuc', r))]).toEqual([[403, 'FORBIDDEN'], [403, 'FORBIDDEN']]);
    await dem(X, K1, '5', [{ lot_no: 'B', exp_date: day(20), qty: '5' }]);
    expect(await ma(buoc('ql2', 'khoi-phuc', r))).toEqual([409, 'STOCK_INSUFFICIENT']); expect([await du(), (await suKien(r)).length]).toEqual([[5, 0], 2]);
    await dem(X, K1, '14', [{ lot_no: 'Z', exp_date: day(1), qty: '4' }, { lot_no: 'A', exp_date: day(10), qty: '5' }, { lot_no: 'B', exp_date: day(20), qty: '5' }]);
    expect(await k.ok(buoc('ql2', 'khoi-phuc', r))).toMatchObject({ status: 'received', direction: 'in', dot: 2, close_reason: '', total_received: '6' });
    expect([await du(), await lo()]).toEqual([[8, 6], { 'K1:B': 4, 'K1:Z': 4, 'K2:A': 5, 'K2:B': 1 }]); // đúng hàng đã từ chối, không lấy lô Z mới về
    expect(await suKien(r)).toEqual([['shipped', 1], ['rejected', 1], ['shipped', 2], ['received', 2]]);
    expect(await ma(buoc('ql2', 'khoi-phuc', r))).toEqual([409, 'TRANSFER_STATE']);
    const g = (await k.ok(k.goi('ql1', 'GET', `${P}/nhat-ky?chi_nhanh=CN1`))).rows.filter((x: O) => x.transfer_ref === r).map((x: O) => x.title);
    expect(g).toEqual(['Nhận đủ hàng', 'Khôi phục phiếu bị từ chối', 'Bên nhận từ chối phiếu', 'Lập phiếu và xuất kho']);
    await k.ok(buoc('ql1', 'huy', r)); await dem(X, K1, '10', [{ lot_no: 'A', exp_date: day(10), qty: '5' }, { lot_no: 'B', exp_date: day(20), qty: '5' }]);
  });

  it('phiếu trả bị từ chối: hàng đó đã trả bằng phiếu khác, hoặc phiếu gốc đã huỷ thì không khôi phục được', async () => {
    const goc = (await lap('4')).transfer_ref; await k.ok(buoc('tn2', 'nhan', goc));
    const tra = async (qty: string) => { const t = (await k.ok(buoc('tn2', 'tra', goc, { lines: [{ line_key: 'a', qty }] }))).transfer_ref; await k.ok(buoc('qlb', 'duyet-xuat', t)); return t as string; };
    const t1 = await tra('3'); await k.ok(buoc('ql1', 'tu-choi', t1)); const t2 = await tra('2');
    expect(await ma(buoc('ql1', 'khoi-phuc', t1))).toEqual([400, 'OVER_RETURN']); expect(await du()).toEqual([6, 2]);
    await k.ok(buoc('ql2', 'huy', t2)); await k.ok(buoc('ql1', 'khoi-phuc', t1)); expect(await du()).toEqual([9, 1]);
    await k.ok(buoc('ql2', 'huy', t1)); const t3 = await tra('1'); await k.ok(buoc('ql1', 'tu-choi', t3)); await k.ok(buoc('ql1', 'huy', goc));
    expect(await ma(buoc('ql1', 'khoi-phuc', t3))).toEqual([409, 'TRANSFER_STATE']); expect([await du(), await lo()]).toEqual([[10, 0], { 'K1:A': 5, 'K1:B': 5 }]);
  });

  it('60 bước ngẫu nhiên có hạt giống trên ba phiếu, gồm cả làm lại: tổng tồn và hàng đang đi không đổi, không lô nào âm; huỷ hết thì đúng như đầu', async () => {
    let h = 20261228; const ngau = (n: number) => { h = (h * 1103515245 + 12345) % 2147483648; return Math.floor((h / 2147483648) * n); };
    const refs = [(await lap('3')).transfer_ref, (await lap('4')).transfer_ref, (await lap('2')).transfer_ref]; let duoc = 0; const da = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const r = refs[ngau(3)]!, st = String((await pgq('SELECT status FROM kiot_chuyen_kho WHERE tenant_id = $1 AND transfer_ref = $2', [A, r]))[0]!.status), DI: O = { draft: ['duyet-xuat'], shipped: ['bo-xuat', 'nhan', 'tu-choi'], receiving: ['nhan', 'bo-nhan'], received: ['bo-nhan'], rejected: ['khoi-phuc'] };
      const moi = ['bo-xuat', 'duyet-xuat', 'nhan', 'bo-nhan', 'tu-choi', 'khoi-phuc'], co = ngau(5) ? DI[st] as string[] : moi, viec = co[ngau(co.length)]!, // một phần năm số bước là bước bất kỳ, kể cả bước sai
        x = await buoc(viec === 'duyet-xuat' ? 'qlb' : 'ql', viec, r, viec === 'nhan' && ngau(2) ? { lines: [{ line_key: 'a', qty: '1' }] } : {});
      expect([200, 400, 409], `${viec}: ${x.body}`).toContain(x.statusCode); if (x.statusCode === 200) { duoc++; da.add(viec); }
      const [a, b] = await du() as [number, number], v = await Promise.all(refs.map((q) => k.ok(k.goi('ql', 'GET', `${P}/phieu/${q}`)))), di = v.reduce((s, p) => s + (p.status === 'shipped' || p.status === 'receiving' ? Number(p.total_pending) : 0), 0);
      expect(a + b + di, `bước ${i} ${viec}`).toBe(10); const l = await lo(); expect(Object.values(l).every((q) => Number(q) > 0)).toBe(true); expect(Object.values(l).reduce((s: number, q) => s + Number(q), 0)).toBe(a + b);
    }
    expect(da.size).toBe(6); expect(duoc).toBeGreaterThan(30);
    for (const r of refs) { const x = await buoc('ql', 'huy', r); expect([200, 409]).toContain(x.statusCode); }
    expect([await du(), await lo()]).toEqual([[10, 0], { 'K1:A': 5, 'K1:B': 5 }]);
  }, 180_000); // khoảng 50 giây; như các ca ngẫu nhiên khác của chuyển kho

  it('CSDL: không ai đưa phiếu về nháp mà bỏ qua đợt mới, khi còn lần nhận, hay mở lại phiếu đã huỷ', async () => {
    const r = (await lap('2')).transfer_ref, sua = (set: string) => pgq(`UPDATE kiot_chuyen_kho SET ${set} WHERE tenant_id = $1 AND transfer_ref = $2`, [A, r]);
    await expect(sua("status = 'draft', shipped_by = NULL, shipped_at = NULL")).rejects.toThrow('không sửa được'); await expect(sua("status = 'draft', dot = 2")).rejects.toThrow('không sửa được'); await expect(sua('dot = 2')).rejects.toThrow('không sửa được');
    await k.ok(buoc('ql', 'nhan', r, { lines: [{ line_key: 'a', qty: '1' }] })); await pgq("UPDATE kiot_chuyen_kho SET status = 'shipped' WHERE tenant_id = $1 AND transfer_ref = $2", [A, r]);
    await expect(sua("status = 'draft', dot = 2, shipped_by = NULL, shipped_at = NULL")).rejects.toThrow('còn lần nhận');
    await sua("status = 'receiving'"); await k.ok(buoc('ql', 'huy', r)); await expect(sua("status = 'shipped', dot = 2")).rejects.toThrow('không sửa được'); await expect(sua("status = 'draft', dot = 2")).rejects.toThrow('không sửa được');
  });

  it('huỷ hết đề nghị chờ: chỉ của chi nhánh mình lập, chỉ đề nghị đang chờ, kể cả ngày trước; còn nguyên phiếu, lý do, người huỷ; phải có quyền duyệt', async () => {
    const xin = async (ten: string, cn: string): Promise<O> => k.ok(k.goi(ten, 'POST', D, { to_chi_nhanh: cn, lines: [{ line_key: 'a', item_id: X, qty: '1' }] })), het = (ten: string, body: O = {}) => k.goi(ten, 'POST', `${D}/huy-het`, { reason: 'dọn đề nghị cũ', ...body });
    await k.ok(k.goi('ql', 'POST', P, { from_kho: K1, to_kho: K2, lines: [{ line_key: 'a', item_id: X, qty: '3' }] })).then((p: O) => k.ok(buoc('ql', 'nhan', p.transfer_ref)));
    const a = await xin('tn1', 'CN2'), b = await xin('tn1', 'CN2'), c = await xin('tn1', 'CN2'), kia = await xin('tn2', 'CN1');
    await k.ok(k.goi('ql2', 'POST', `${D}/duyet`, { request_ref: c.request_ref })); await pgq('UPDATE kiot_de_nghi_chuyen SET doc_date = $3::date WHERE tenant_id = $1 AND request_ref = $2', [A, a.request_ref, day(-9)], true);
    expect([(await het('tn1')).statusCode, (await het('ql1', { chi_nhanh: 'CN2' })).statusCode, (await het('ql1', { reason: 'dọn' })).statusCode]).toEqual([403, 403, 400]);
    expect(await k.ok(het('ql1'))).toEqual({ chi_nhanh: 'CN1', cancelled: [a, b].map((x) => ({ request_ref: x.request_ref, request_no: x.request_no })) });
    const tt = async () => (await pgq('SELECT request_ref AS r, status AS s, close_reason AS l, decided_by AS n FROM kiot_de_nghi_chuyen WHERE tenant_id = $1 ORDER BY id', [A])).map((x) => [x.r, x.s, x.l, x.n]);
    expect(await tt()).toEqual([[a.request_ref, 'cancelled', 'dọn đề nghị cũ', 'user:ql1'], [b.request_ref, 'cancelled', 'dọn đề nghị cũ', 'user:ql1'], [c.request_ref, 'converted', '', 'user:ql2'], [kia.request_ref, 'pending', '', null]]);
    expect(await suKien(a.request_ref)).toEqual([['submitted', undefined], ['cancelled', undefined]]); expect((await k.ok(het('ql1'))).cancelled).toEqual([]);
  });
});
