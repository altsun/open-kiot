// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:55 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-KHO — bảo toàn hàng: tồn mọi kho + hàng đang đi đường không đổi qua mọi thứ tự xuất / nhận / bỏ nhận / từ chối / huỷ;
//   chính sách tồn âm, một người ghi (ADR-0010) và khoá ở CSDL. Mô hình đối chiếu viết riêng ở đây bằng số nguyên, không gọi hàm của kernel.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 910000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>, X: string, K1: string, K2: string;
const P = '/kiot/chuyen-kho';
const lap = (from: string, to: string, qty: number, mode = 'ship', item = X) => k.goi('ql', 'POST', P, { from_kho: from, to_kho: to, mode, lines: [{ line_key: 'a', item_id: item, qty: String(qty) }] });
const buoc = (viec: string, ref: string, body: object = {}) => k.goi(viec === 'duyet-xuat' ? 'ql2' : 'ql', 'POST', `${P}/${viec}`, { transfer_ref: ref, ...body });
/** Đọc thẳng CSDL: số dư, tổng chuyển động, hàng đang đi (dòng của phiếu đang chuyển trừ lần nhận còn hiệu lực). */
const doc = async (item = X) => (await pgq(`SELECT
  (SELECT coalesce(sum(qty_base) FILTER (WHERE kho = $3), 0)::int FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2) AS k1,
  (SELECT coalesce(sum(qty_base) FILTER (WHERE kho = $4), 0)::int FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2) AS k2,
  (SELECT coalesce(sum(qty_base), 0)::int FROM kiot_stock_move WHERE tenant_id = $1 AND item_id = $2) AS so,
  (SELECT coalesce(sum(d.qty_base - coalesce((SELECT sum(n.qty_base) FROM kiot_chuyen_kho_nhan n WHERE n.tenant_id = d.tenant_id AND n.transfer_id = d.transfer_id AND n.line_key = d.line_key AND n.cancelled_at IS NULL), 0)), 0)::int
     FROM kiot_chuyen_kho_dong d JOIN kiot_chuyen_kho c ON c.tenant_id = d.tenant_id AND c.id = d.transfer_id WHERE d.tenant_id = $1 AND d.item_id = $2 AND c.status IN ('shipped', 'receiving')) AS di`,
[A, item, K1, K2]))[0] as { k1: number; k2: number; so: number; di: number };

/** Mô hình: phiếu = kho gửi, số xuất, chồng các lần nhận; st rỗng khi chưa xuất hoặc đã đóng. */
interface M { ref: string; tu: 0 | 1; q: number; st: 'nhap' | 'di' | 'dong'; nhan: number[] }
type Op = 'duyet-xuat' | 'nhan1' | 'nhan' | 'bo-nhan' | 'tu-choi' | 'huy';
const OPS: Op[] = ['duyet-xuat', 'nhan1', 'nhan', 'bo-nhan', 'tu-choi', 'huy'];
const da = (m: M) => m.nhan.reduce((a, b) => a + b, 0);
/** Áp bước lên mô hình; false = bước phải bị chặn và không đổi gì. */
function ap(kho: [number, number], m: M, op: Op): boolean {
  const den = 1 - m.tu as 0 | 1, con = m.q - da(m);
  const tru = (i: 0 | 1, q: number) => { if (kho[i] < q) return false; kho[i] -= q; return true; };
  if (op === 'duyet-xuat') { if (m.st !== 'nhap' || !tru(m.tu, m.q)) return false; m.st = 'di'; return true; }
  if (op === 'huy' && m.st === 'nhap') { m.st = 'dong'; return true; }
  if (m.st !== 'di') return false;
  if (op === 'nhan1' || op === 'nhan') { if (con === 0) return false; const q = op === 'nhan1' ? 1 : con; kho[den] += q; m.nhan.push(q); return true; }
  if (op === 'bo-nhan') { if (!m.nhan.length || !tru(den, m.nhan.at(-1)!)) return false; m.nhan.pop(); return true; }
  if (op === 'tu-choi' && m.nhan.length) return false;
  if (!tru(den, da(m))) return false;
  kho[m.tu] += m.q; m.nhan = []; m.st = 'dong';
  return true;
}
const chay = (m: M, op: Op) => (op === 'nhan1' ? buoc('nhan', m.ref, { lines: [{ line_key: 'a', qty: '1' }] }) : buoc(op, m.ref));

beforeAll(async () => {
  k = await khung('kiotcb', { ql: { tenant: A, role: 'kiot_quan_ly' }, ql2: { tenant: A, role: 'kiot_quan_ly' } });
  [K1, K2] = [`K1${k.RUN}`, `K2${k.RUN}`];
  await k.quay(A, `A${k.RUN}`, K1, 'CN1'); await k.quay(A, `B${k.RUN}`, K2, 'CN2');
  X = await k.hang('ql', `X${k.RUN}`, K1, '1000');
});
afterAll(() => k?.dong());

describe('L4-CHUYEN-KHO bảo toàn hàng', () => {
  it('mọi dãy bước hợp lệ dài đến 4 trên một phiếu, tại mỗi nút thử cả bước sai: tổng tồn + đang đi luôn là 1000', async () => {
    // duyệt cây bằng mô hình để lấy các dãy hợp lệ dài nhất, rồi chạy từng dãy trên API
    const day: Op[][] = [];
    const cay = (ops: Op[]) => {
      const tiep = OPS.filter((op) => { const kho: [number, number] = [1000, 0], m: M = { ref: '', tu: 0, q: 3, st: 'nhap', nhan: [] }; ops.forEach((o) => ap(kho, m, o)); return ap(kho, m, op); });
      if (!tiep.length || ops.length === 4) day.push(ops); else tiep.forEach((op) => cay([...ops, op]));
    };
    cay([]);
    expect(day.length).toBeGreaterThan(15);
    const kho: [number, number] = [1000, 0];
    for (const ops of day) {
      const m: M = { ref: (await k.ok(lap(K1, K2, 3, 'draft'))).transfer_ref, tu: 0, q: 3, st: 'nhap', nhan: [] };
      for (const op of ops) {
        for (const sai of OPS.filter((o) => !ap([...kho], structuredClone(m), o)).slice(0, 2)) expect((await chay(m, sai)).statusCode, `${ops.join()} / sai ${sai}`).toBe(409);
        const r = await chay(m, op);
        expect([r.statusCode, ap(kho, m, op)], `${ops.join()} / ${op}: ${r.body}`).toEqual([200, true]);
        const d = await doc();
        expect({ k1: d.k1, k2: d.k2, tong: d.k1 + d.k2 + d.di, so: d.so }, `${ops.join()} / ${op}`).toEqual({ k1: kho[0], k2: kho[1], tong: 1000, so: d.k1 + d.k2 });
      }
      if (m.st !== 'dong') { await k.ok(buoc('huy', m.ref)); ap(kho, m, 'huy'); }
    }
  }, 300_000);

  it('ba phiếu xen kẽ hai chiều, tồn sát nút: 120 bước ngẫu nhiên có hạt giống khớp mô hình, không kho nào âm', async () => {
    const Z = await k.hang('ql', `Z${k.RUN}`, K1, '6');
    let hat = 20261227;
    const rnd = (n: number) => { hat = (hat * 1103515245 + 12345) % 2147483648; return Math.floor(hat / 65536) % n; };
    const kho: [number, number] = [6, 0], ms: M[] = [];
    let chan = 0;
    for (let i = 0; i < 120; i++) {
      const song = ms.filter((m) => m.st !== 'dong');
      if (song.length < 3) {
        const tu = rnd(2) as 0 | 1, q = 1 + rnd(4);
        ms.push({ ref: (await k.ok(lap(tu ? K2 : K1, tu ? K1 : K2, q, 'draft', Z))).transfer_ref, tu, q, st: 'nhap', nhan: [] });
        continue;
      }
      const m = song[rnd(song.length)]!, op = OPS[rnd(OPS.length)]!, r = await chay(m, op), duoc = ap(kho, m, op);
      expect(r.statusCode, `bước ${i} ${op}: ${r.body}`).toBe(duoc ? 200 : 409);
      if (!duoc) chan++;
      const d = await doc(Z);
      expect({ k1: d.k1, k2: d.k2, tong: d.k1 + d.k2 + d.di, so: d.so }, `bước ${i} ${op}`).toEqual({ k1: kho[0], k2: kho[1], tong: 6, so: d.k1 + d.k2 });
      expect(Math.min(d.k1, d.k2)).toBeGreaterThanOrEqual(0);
    }
    expect(chan).toBeGreaterThan(5);
  }, 300_000);

  it('hai phiếu cùng xuất món cuối ⇒ một được; mười lệnh ngược chiều cùng lúc không khoá chéo, vẫn bảo toàn', async () => {
    const V = await k.hang('ql', `V${k.RUN}`, K1, '1');
    const r = await Promise.all([lap(K1, K2, 1, 'ship', V), lap(K1, K2, 1, 'ship', V)]);
    expect(r.map((x) => x.statusCode).sort()).toEqual([201, 409]);
    expect(r.find((x) => x.statusCode === 409)!.body).toContain('STOCK_INSUFFICIENT');
    await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: K2, lines: [{ item_id: X, counted: '100' }] }));
    const truoc = await doc(), kq = await Promise.all(Array.from({ length: 10 }, (_, i) => (i % 2 ? lap(K1, K2, 1) : lap(K2, K1, 1))));
    expect(kq.map((x) => x.statusCode)).toEqual(Array(10).fill(201));
    await Promise.all(kq.map((x) => k.ok(buoc('nhan', x.json().data.transfer_ref))));
    expect(await doc()).toEqual(truoc);
  });

  it('nhận và huỷ (hoặc bỏ nhận và huỷ) cùng một phiếu cùng lúc: thứ tự nào cũng bảo toàn, phiếu đã huỷ không còn lần nhận hiệu lực', async () => {
    const truoc = await doc(), refs: string[] = [];
    for (let i = 0; i < 12; i++) {
      const p = await k.ok(lap(i % 2 ? K1 : K2, i % 2 ? K2 : K1, 2));
      refs.push(p.transfer_ref);
      if (i % 3 === 0) await k.ok(buoc('nhan', p.transfer_ref, { lines: [{ line_key: 'a', qty: '1' }] }));
    }
    const kq = await Promise.all(refs.flatMap((r, i) => [buoc(i % 3 === 0 ? 'bo-nhan' : 'nhan', r), buoc('huy', r)]));
    expect(kq.filter((_, i) => i % 2).map((x) => x.statusCode)).toEqual(Array(12).fill(200));
    expect(kq.every((x) => x.statusCode === 200 || x.statusCode === 409)).toBe(true);
    expect(await doc()).toEqual(truoc);
    expect((await pgq('SELECT count(*)::int AS n FROM kiot_chuyen_kho_nhan n JOIN kiot_chuyen_kho c ON c.id = n.transfer_id WHERE c.transfer_ref = ANY($1) AND n.cancelled_at IS NULL', [refs]))[0]!.n).toBe(0);
  });

  it('kho gửi thiếu tồn ⇒ chặn cả phiếu; đã bán hàng vừa nhận thì không bỏ nhận, không huỷ được; cửa hàng cho tồn âm ⇒ xuất được', async () => {
    const W = await k.hang('ql', `W${k.RUN}`, K1, '2'), dem = async () => (await pgq('SELECT count(*)::int AS n FROM kiot_chuyen_kho WHERE tenant_id = $1', [A]))[0]!.n;
    const n = await dem(), thieu = await lap(K1, K2, 3, 'ship', W);
    expect([thieu.statusCode, thieu.body.includes('không đủ tồn để xuất chuyển'), await dem()]).toEqual([409, true, n]);
    const p = await k.ok(lap(K1, K2, 2, 'ship', W));
    await k.ok(buoc('nhan', p.transfer_ref));
    await k.ban('ql', `B${k.RUN}`, W, [{ method: 'TM', amount: '100000' }]);
    for (const v of ['bo-nhan', 'huy']) expect((await buoc(v, p.transfer_ref)).body, v).toContain('hàng đã bán hoặc đã chuyển đi');
    expect(await doc(W)).toEqual({ k1: 0, k2: 1, so: 1, di: 0 });
    await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/chinh-sach-ton', { value: 'allow_negative', reason: 'thử tồn âm' }));
    await k.ok(lap(K1, K2, 3, 'ship', W));
    expect(await doc(W)).toEqual({ k1: -3, k2: 1, so: -2, di: 3 });
    await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/chinh-sach-ton', { value: 'block', reason: 'trả lại' }));
  });

  it('CSDL: không xoá phiếu, không đổi dòng sau khi xuất, không mở lại phiếu đã huỷ, không sửa lần nhận hay chuyển động', async () => {
    const p = await k.ok(lap(K1, K2, 2)), r = p.transfer_ref, id = `(SELECT id FROM kiot_chuyen_kho WHERE tenant_id = ${A} AND transfer_ref = '${r}')`;
    await k.ok(buoc('nhan', r));
    await expect(pgq('DELETE FROM kiot_chuyen_kho WHERE transfer_ref = $1', [r])).rejects.toThrow(/không xoá/);
    await expect(pgq(`UPDATE kiot_chuyen_kho_dong SET qty_base = 9 WHERE transfer_id = ${id}`)).rejects.toThrow(/phiếu nháp/);
    await expect(pgq(`UPDATE kiot_chuyen_kho_nhan SET qty_base = 9 WHERE transfer_id = ${id}`)).rejects.toThrow(/chỉ thêm/);
    await expect(pgq('UPDATE kiot_chuyen_kho SET to_kho = $2 WHERE transfer_ref = $1', [r, 'KHAC'])).rejects.toThrow(/đã xuất/);
    await expect(pgq('UPDATE kiot_stock_move SET qty_base = 9 WHERE source_doc_ref = $1', [r])).rejects.toThrow();
    await k.ok(buoc('huy', r));
    await expect(pgq(`UPDATE kiot_chuyen_kho SET status = 'shipped' WHERE transfer_ref = $1`, [r])).rejects.toThrow(/đã đóng/);
  });

  it('Open POS đang ghi (ADR-0010) ⇒ lập, nhận, huỷ đều 409, tồn không đổi; nháp vẫn lưu được', async () => {
    const p = await k.ok(lap(K1, K2, 1)), truoc = await doc();
    await pgq(`UPDATE tenants SET settings = jsonb_set(coalesce(settings, '{}'), '{kiot}', coalesce(settings->'kiot', '{}') || '{"cutover":"legacy"}') WHERE id = $1`, [A]);
    for (const r of [await lap(K1, K2, 1), await buoc('nhan', p.transfer_ref), await buoc('huy', p.transfer_ref)]) expect([r.statusCode, r.body.includes('CUTOVER_NO_SELL')], r.body).toEqual([409, true]);
    expect((await lap(K1, K2, 1, 'draft')).statusCode).toBe(201);
    expect(await doc()).toEqual(truoc);
  });
});
