// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:17 PM Johnny Chu - Chu Hoàng Anh] L4-TRA-THIEU — phần thiếu và hàng trả của phiếu chuyển kho, qua HTTP thật trên PostgreSQL. Luật theo open-ketoan@e387cf7f4
//   phieu-chuyen-kho.ts returnTransfer, settleTransfer, unreceiveTransfer. Mô hình đối chiếu viết riêng ở đây bằng số nguyên.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 950000 + (Date.now() % 9000), P = '/kiot/chuyen-kho';
let k: Awaited<ReturnType<typeof khung>>, X: string, Y: string, K1: string, K2: string;
type O = Record<string, unknown>;
const buoc = (ten: string, v: string, ref: string, them: O = {}) => k.goi(ten, 'POST', `${P}/${v}`, { transfer_ref: ref, ...them });
const xuat = async (qty: string, item = X, y = '') => (await k.ok(k.goi('ql', 'POST', P, { from_kho: K1, to_kho: K2, lines: [{ line_key: 'a', item_id: item, qty }, ...(y ? [{ line_key: 'b', item_id: Y, qty: y }] : [])] }))).transfer_ref as string;
const bb = (ref: string, cause: string, qty: string, ten = 'ql2', line_key = 'a') => buoc(ten, 'bien-ban', ref, { note: 'Kiểm đếm cùng tài xế', lines: [{ line_key, qty, cause }] });
const tra = (ref: string, qty: string, ten = 'tn2', idem?: string) => k.goi(ten, 'POST', `${P}/tra`, { transfer_ref: ref, lines: [{ line_key: 'a', qty }], note: 'sai mẫu' }, idem);
const ma = async (r: ReturnType<typeof bb>) => { const x = await r; return `${x.statusCode} ${x.json().error?.details?.code ?? ''}`.trim(); };
const xem = (ref: string, ten = 'ql') => k.ok(k.goi(ten, 'GET', `${P}/phieu/${ref}`));
/** Số dư hai kho, tổng sổ kho, đang trên đường (xuất − lần xử lý còn hiệu lực), đã mất (biên bản mất còn hiệu lực). */
const doc = async (item = X) => (await pgq(`SELECT
  (SELECT coalesce(sum(qty_base) FILTER (WHERE kho = $3), 0)::int FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2) AS k1,
  (SELECT coalesce(sum(qty_base) FILTER (WHERE kho = $4), 0)::int FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2) AS k2,
  (SELECT coalesce(sum(qty_base), 0)::int FROM kiot_stock_move WHERE tenant_id = $1 AND item_id = $2) AS so,
  (SELECT coalesce(sum(d.qty_base - coalesce((SELECT sum(n.qty_base) FROM kiot_chuyen_kho_nhan n WHERE n.tenant_id = d.tenant_id AND n.transfer_id = d.transfer_id AND n.line_key = d.line_key AND n.cancelled_at IS NULL), 0)), 0)::int
     FROM kiot_chuyen_kho_dong d JOIN kiot_chuyen_kho c ON c.tenant_id = d.tenant_id AND c.id = d.transfer_id WHERE d.tenant_id = $1 AND d.item_id = $2 AND c.status IN ('shipped', 'receiving')) AS di`, [A, item, K1, K2]))[0] as { k1: number; k2: number; so: number; di: number };

beforeAll(async () => {
  const q = (branchScope?: string[]) => ({ tenant: A, role: 'kiot_quan_ly' as const, ...(branchScope ? { branchScope } : {}) });
  k = await khung('kiottt', { ql: q(), qlx: q(), ql1: q(['CN1']), ql2: q(['CN2']), ql2b: q(['CN2']), tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] } });
  [K1, K2] = [`K1${k.RUN}`, `K2${k.RUN}`];
  await k.quay(A, `A${k.RUN}`, K1, 'CN1'); await k.quay(A, `B${k.RUN}`, K2, 'CN2');
  X = await k.hang('ql', `X${k.RUN}`, K1, '1000'); Y = await k.hang('ql', `Y${k.RUN}`, K1, '50');
});
afterAll(() => k?.dong());

describe('L4-TRA-THIEU phiếu trả, biên bản chênh lệch', () => {
  it('nhận thiếu: phần thiếu vẫn chờ, phần mềm không tự lập phiếu trả', async () => {
    const r = await xuat('10'); await k.ok(buoc('tn2', 'nhan', r, { lines: [{ line_key: 'a', qty: '7' }] }));
    expect(await xem(r)).toMatchObject({ status: 'receiving', return_of: null, returns: [], lines: [{ received: '7', settled: '0', returned: '0', pending: '3' }] });
    await k.ok(buoc('ql', 'huy', r));
  });

  it('phiếu trả: nháp chuyển ngược nối phiếu gốc, tồn chưa đổi; người khác duyệt xuất, kho gửi nhận mới đổi; gửi lại cùng khoá không ra phiếu hai', async () => {
    const r = await xuat('10'), t0 = await doc(); await k.ok(buoc('tn2', 'nhan', r));
    const khoa = `tra-${k.RUN}`, t = await k.ok(tra(r, '4', 'tn2', khoa)), lai = await k.ok(tra(r, '4', 'tn2', khoa));
    expect(lai.transfer_ref).toBe(t.transfer_ref);
    expect(t).toMatchObject({ status: 'draft', return_of: r, from_kho: K2, to_kho: K1, from_branch: 'CN2', to_branch: 'CN1', created_by: 'user:tn2', lines: [{ line_key: 'a', item_id: X, qty_base: '4' }] });
    expect(await doc()).toMatchObject({ k1: t0.k1, k2: 10 });
    expect(await xem(r)).toMatchObject({ status: 'received', returns: [{ transfer_ref: t.transfer_ref, status: 'draft', total_qty: '4' }], lines: [{ received: '10', returned: '4' }] });
    expect((await buoc('ql1', 'duyet-xuat', t.transfer_ref)).statusCode).toBe(403); // phiếu trả xuất từ kho nhận cũ
    await k.ok(buoc('ql2', 'duyet-xuat', t.transfer_ref)); expect(await doc()).toMatchObject({ k1: t0.k1, k2: 6, di: 4 });
    await k.ok(buoc('ql1', 'nhan', t.transfer_ref)); expect(await doc()).toMatchObject({ k1: t0.k1 + 4, k2: 6, di: 0 });
    await k.ok(buoc('ql', 'huy', t.transfer_ref)); await k.ok(buoc('ql', 'huy', r)); expect((await doc()).k1).toBe(1000);
  });

  it('không trả quá số đã nhận trừ các phiếu trả còn hiệu lực, cả khi năm người cùng lập; phiếu trả huỷ thì trả lại chỗ; phần chưa nhận không trả bằng phiếu', async () => {
    const r = await xuat('10', X, '5'); expect(await ma(tra(r, '1'))).toBe('409 TRANSFER_STATE');
    await k.ok(buoc('tn2', 'nhan', r, { lines: [{ line_key: 'a', qty: '6' }, { line_key: 'b', qty: '0' }] }));
    expect(await ma(tra(r, '7'))).toBe('400 OVER_RETURN');
    expect(await ma(k.goi('tn2', 'POST', `${P}/tra`, { transfer_ref: r, lines: [{ line_key: 'b', qty: '1' }] }))).toBe('400 OVER_RETURN');
    expect(await ma(k.goi('tn2', 'POST', `${P}/tra`, { transfer_ref: r, lines: [{ line_key: 'a', qty: '1' }, { line_key: 'a', qty: '1' }] }))).toBe('400 LINE_DUPLICATE');
    const kq = await Promise.all([1, 2, 3, 4, 5].map(() => tra(r, '2'))); expect(kq.map((x) => x.statusCode).sort()).toEqual([201, 201, 201, 400, 400]);
    const t = kq.find((x) => x.statusCode === 201)!.json().data; expect(await ma(tra(r, '1'))).toBe('400 OVER_RETURN');
    await k.ok(buoc('ql2', 'huy', t.transfer_ref)); await k.ok(tra(r, '2'));
    const nhap = (await xem(r)).returns.find((x: O) => x.status === 'draft');
    expect(await ma(k.goi('ql', 'POST', `${P}/sua`, { transfer_ref: nhap.transfer_ref, version: 1, from_kho: K2, to_kho: K1, lines: [{ line_key: 'a', item_id: X, qty: '99' }] }))).toBe('409 RETURN_LOCKED');
    await k.ok(buoc('ql', 'huy', r)); expect((await doc()).k1).toBe(1000);
  });

  it('bỏ nhận hay huỷ phiếu gốc: phiếu trả nháp huỷ theo, phiếu trả đã xuất thì chặn; bỏ biên bản không đụng phiếu trả', async () => {
    const r = await xuat('10'); await k.ok(buoc('tn2', 'nhan', r, { lines: [{ line_key: 'a', qty: '6' }] }));
    const t = await k.ok(tra(r, '2')); await k.ok(bb(r, 'transit_loss', '4')); await k.ok(buoc('ql2', 'bo-nhan', r));
    expect((await xem(t.transfer_ref)).status).toBe('draft');
    await k.ok(buoc('ql2', 'bo-nhan', r)); expect(await xem(t.transfer_ref)).toMatchObject({ status: 'cancelled' }); expect(await xem(r)).toMatchObject({ status: 'shipped', lines: [{ received: '0', returned: '0', pending: '10' }] });
    await k.ok(buoc('tn2', 'nhan', r)); const s = await k.ok(tra(r, '2')); await k.ok(buoc('ql2', 'duyet-xuat', s.transfer_ref));
    const truoc = await doc(); for (const [ai, v] of [['tn2', 'bo-nhan'], ['ql1', 'huy']] as const) expect(await ma(buoc(ai, v, r)), v).toBe('409 RETURN_SHIPPED');
    expect(await doc()).toEqual(truoc);
    await k.ok(buoc('ql', 'huy', s.transfer_ref)); await k.ok(buoc('ql', 'huy', r)); expect((await doc()).k1).toBe(1000);
  });

  it('biên bản: giao thiếu và quay về cộng lại kho gửi; mất trên đường, quy trách nhiệm, hao hụt không vào tồn kho nào; hết chờ thì phiếu xong', async () => {
    const r = await xuat('10', X, '4'), t0 = await doc(); await k.ok(buoc('tn2', 'nhan', r, { lines: [{ line_key: 'a', qty: '5' }] }));
    expect(await k.ok(bb(r, 'sender_short', '2'))).toMatchObject({ status: 'receiving', lines: [{ received: '5', settled: '2', pending: '3' }, { received: '4', pending: '0' }] });
    expect(await doc()).toMatchObject({ k1: t0.k1 + 2, k2: 5, di: 3 });
    const x = await k.ok(bb(r, 'transit_loss', '3'));
    expect(x).toMatchObject({ status: 'received', total_received: '9', total_pending: '0', receipts: [{ n: 1, kind: 'receipt' }, { n: 2, kind: 'settlement', lines: [{ line_key: 'a', qty: '2', cause: 'sender_short' }] }, { n: 3, kind: 'settlement', note: 'Kiểm đếm cùng tài xế' }] });
    const d = await doc(); expect(d).toEqual({ k1: t0.k1 + 2, k2: 5, di: 0, so: t0.k1 + 7 });
    const so = await pgq("SELECT kho, reason, sum(qty_base)::int AS q FROM kiot_stock_move WHERE tenant_id = $1 AND source_doc_ref = $2 AND item_id = $3 GROUP BY 1, 2 ORDER BY 1, 2", [A, r, X]);
    expect(so).toEqual([{ kho: K1, reason: 'transfer_out', q: -10 }, { kho: K1, reason: 'transfer_return', q: 2 }, { kho: K2, reason: 'adjust', q: -3 }, { kho: K2, reason: 'transfer_in', q: 8 }]);
    const ev = await pgq("SELECT data FROM event_outbox WHERE tenant_id = $1 AND subject = $2 AND type = 'kiot.transfer.settled' ORDER BY seq", [A, r]);
    expect(ev.map((e) => (e.data as { settled_lines: unknown }).settled_lines)).toEqual([[{ line_key: 'a', qty: '2', cause: 'sender_short' }], [{ line_key: 'a', qty: '3', cause: 'transit_loss' }]]);
    expect(JSON.stringify(ev)).not.toMatch(/amount|cost|price/);
    await k.ok(buoc('ql', 'huy', r)); expect((await doc()).k1).toBe(1000);
  });

  it('biên bản sai: vượt số còn chờ, thiếu nội dung, nguyên nhân lạ, phiếu đã nhận đủ, cả phiếu quay về (phải từ chối), bên gửi hay thu ngân lập ⇒ chặn, tồn không đổi', async () => {
    const r = await xuat('10'), t0 = await doc();
    expect(await ma(bb(r, 'transit_loss', '11'))).toBe('400 OVER_SETTLE'); expect(await ma(bb(r, 'returned', '10'))).toBe('409 ALL_BACK');
    expect(await ma(bb(r, 'returned', '0'))).toBe('400 QTY_INVALID'); expect((await bb(r, 'khac', '1')).statusCode).toBe(400);
    expect((await buoc('ql2', 'bien-ban', r, { note: 'mất', lines: [{ line_key: 'a', qty: '1', cause: 'liable' }] })).statusCode).toBe(400);
    for (const ai of ['ql1', 'tn2']) expect((await bb(r, 'liable', '1', ai)).statusCode, ai).toBe(403);
    expect((await tra(r, '1', 'ql1')).statusCode).toBe(403);
    await k.ok(bb(r, 'returned', '6')); expect(await ma(bb(r, 'sender_short', '4'))).toBe('409 ALL_BACK');
    await k.ok(buoc('tn2', 'nhan', r)); expect(await ma(bb(r, 'liable', '1'))).toBe('409 TRANSFER_STATE');
    expect(await doc()).toMatchObject({ k1: t0.k1 + 6, k2: 4, di: 0 }); await k.ok(buoc('ql', 'huy', r)); expect((await doc()).k1).toBe(1000);
  });

  it('nhận nốt và lập biên bản cùng lúc cho cùng phần chờ: đúng một lệnh được', async () => {
    for (let i = 0; i < 4; i++) {
      const r = await xuat('3'), kq = await Promise.all([buoc('tn2', 'nhan', r), bb(r, 'transit_loss', '3'), bb(r, 'liable', '3', 'ql2b')]);
      expect(kq.filter((x) => x.statusCode === 200).length).toBe(1); expect((await xem(r)).total_pending).toBe('0'); await k.ok(buoc('ql', 'huy', r));
    }
    expect(await doc()).toMatchObject({ k1: 1000, k2: 0, di: 0 });
  });

  it('mọi dãy nhận, biên bản, bỏ lần cuối, huỷ dài đến 4: hai kho + đang đi + đã mất luôn là 1000, sổ kho khớp số dư', async () => {
    type M = { q: number; st: 'di' | 'dong'; lan: ['nhan' | 've' | 'mat', number][] }; const OPS = ['nhan1', 've1', 'mat1', 'het', 'bo', 'huy'] as const; type Op = (typeof OPS)[number];
    const tong = (m: M, l?: string) => m.lan.filter((x) => !l || x[0] === l).reduce((a, x) => a + x[1], 0);
    const ap = (m: M, op: Op): boolean => {
      const con = m.q - tong(m); if (m.st === 'dong') return false;
      if (op === 'huy') { m.st = 'dong'; m.lan = []; return true; } if (op === 'bo') return !!m.lan.pop(); if (!con) return false;
      if (op === 've1' && tong(m, 've') + 1 === m.q) return false;
      m.lan.push(op === 'het' ? ['nhan', con] : [op === 'nhan1' ? 'nhan' : op === 've1' ? 've' : 'mat', 1]); return true;
    };
    const chay = (ref: string, op: Op) => (op === 'nhan1' ? buoc('ql', 'nhan', ref, { lines: [{ line_key: 'a', qty: '1' }] }) : op === 'het' ? buoc('ql', 'nhan', ref) : op === 'bo' ? buoc('ql', 'bo-nhan', ref) : op === 'huy' ? buoc('ql', 'huy', ref) : bb(ref, op === 've1' ? 'returned' : 'transit_loss', '1', 'ql'));
    const moi = (): M => ({ q: 2, st: 'di', lan: [] }), day: Op[][] = [];
    const cay = (ops: Op[]) => { const tiep = OPS.filter((op) => { const m = moi(); ops.forEach((o) => ap(m, o)); return ap(m, op); }); if (!tiep.length || ops.length === 4) day.push(ops); else tiep.forEach((op) => cay([...ops, op])); };
    cay([]); expect(day.length).toBeGreaterThan(60);
    // tám nhóm chạy song song, mỗi nhóm một mặt hàng riêng để số đối chiếu không lẫn
    await Promise.all(Array.from({ length: 8 }, async (_, g) => { const H = await k.hang('ql', `H${g}${k.RUN}`, K1, '1000'); for (const ops of day.filter((_d, i) => i % 8 === g)) {
      const m = moi(), ref = await xuat('2', H);
      for (const op of ops) {
        ap(m, op); const r = await chay(ref, op); expect(r.statusCode, `${ops.join()} / ${op}: ${r.body}`).toBe(200);
        const d = await doc(H), song = m.st === 'di';
        expect(d, `${ops.join()} / ${op}`).toEqual({ k1: 1000 - (song ? 2 - tong(m, 've') : 0), k2: tong(m, 'nhan'), di: song ? 2 - tong(m) : 0, so: 1000 - (song ? 2 - tong(m, 've') - tong(m, 'nhan') : 0) });
      }
      if (m.st === 'di') await k.ok(chay(ref, 'huy'));
    } }));
  }, 180_000);

  it('CSDL: không đổi phiếu gốc của phiếu trả, không đổi nguyên nhân biên bản', async () => {
    const r = await xuat('2'); await k.ok(bb(r, 'liable', '1')); await k.ok(buoc('tn2', 'nhan', r)); const t = await k.ok(tra(r, '1')), id = `(SELECT id FROM kiot_chuyen_kho WHERE tenant_id = ${A} AND transfer_ref = '${r}')`;
    await expect(pgq('UPDATE kiot_chuyen_kho SET return_of = NULL WHERE tenant_id = $1 AND transfer_ref = $2', [A, t.transfer_ref])).rejects.toThrow('không sửa được');
    await expect(pgq(`UPDATE kiot_chuyen_kho_nhan SET cause = 'norm_loss' WHERE transfer_id = ${id} AND cause = 'liable'`)).rejects.toThrow('chỉ thêm');
  });
});
