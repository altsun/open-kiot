// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:10 PM Johnny Chu - Chu Hoàng Anh] L4-LO-1 — chuyển kho mang lô (ADR-0012 §8). Bất biến: hàng nào cũng có lô thì ở kho gửi, trên đường, kho nhận đều còn đủ lô, qua mọi thứ tự bước.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_060_000 + (Date.now() % 9000), P = '/kiot/chuyen-kho';
type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let k: Awaited<ReturnType<typeof khung>>, K1 = '', K2 = '', stt = 0;
const lo = (lot_no: string, exp_date: string | null, qty: string) => ({ lot_no, exp_date, qty });
const hang = async (counted: string, lots: object[]) => { const id = await k.hang('ql', `C${++stt}${k.RUN}`, K1, '0'); await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: K1, lines: [{ item_id: id, counted, lots }] })); return id; };
const o = async (kho: string, n = stt) => { const r = (await k.ok(k.goi('ql', 'GET', `/kiot/ton-kho/lo?kho=${kho}&sku=C${n}${k.RUN}`))).rows[0] as O | undefined; return r ? Object.fromEntries([...r.lots.map((l: O) => [l.lot_no, Number(l.qty)]), ...(r.no_lot === '0' ? [] : [['', Number(r.no_lot)]])]) : {}; };
const xuat = async (item: string, qty: string) => (await k.ok(k.goi('ql', 'POST', P, { from_kho: K1, to_kho: K2, lines: [{ line_key: 'a', item_id: item, qty }] }))).transfer_ref as string;
const buoc = (viec: string, ref: string, body: object = {}) => k.goi(viec === 'duyet-xuat' ? 'ql2' : 'ql', 'POST', `${P}/${viec}`, { transfer_ref: ref, ...body });
const nhan = (ref: string, qty: string) => buoc('nhan', ref, { lines: [{ line_key: 'a', qty }] });
const bb = (ref: string, cause: string, qty: string) => buoc('bien-ban', ref, { note: 'biên bản thử', lines: [{ line_key: 'a', qty, cause }] });

beforeAll(async () => {
  k = await khung('kiotlc', { ql: { tenant: A, role: 'kiot_quan_ly' }, ql2: { tenant: A, role: 'kiot_quan_ly' }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  [K1, K2] = [`K1${k.RUN}`, `K2${k.RUN}`]; await k.quay(A, `A${k.RUN}`, K1, 'CN1'); await k.quay(A, `B${k.RUN}`, K2, 'CN2');
});
afterAll(() => k?.dong());

describe('L4-LO chuyển kho mang lô', () => {
  it('xuất lấy hạn gần trước, kể cả lô quá hạn; nhận từng phần theo thứ tự lô đã xuất; bỏ nhận trả đúng lô của lần đó; huỷ thì kho gửi như cũ', async () => {
    const X = await hang('9', [lo('CU', day(-3), '2'), lo('A', day(10), '3'), lo('B', day(20), '3')]), dau = await o(K1), r = await xuat(X, '6'); expect([dau, await o(K1), await o(K2)]).toEqual([{ CU: 2, A: 3, B: 3, '': 1 }, { B: 2, '': 1 }, {}]);
    await k.ok(nhan(r, '3')); expect(await o(K2)).toEqual({ CU: 2, A: 1 }); await k.ok(nhan(r, '2')); expect(await o(K2)).toEqual({ CU: 2, A: 3 });
    await k.ok(buoc('bo-nhan', r)); expect(await o(K2)).toEqual({ CU: 2, A: 1 }); await k.ok(nhan(r, '3')); expect(await o(K2)).toEqual({ CU: 2, A: 3, B: 1 });
    await k.ok(buoc('huy', r)); expect([await o(K1), await o(K2)]).toEqual([dau, {}]);
  });

  it('từ chối: về đủ lô. Biên bản: giao thiếu về đúng lô ở kho gửi, mất thì lô rời cả hai kho; bỏ biên bản rồi nhận thì lô vẫn đủ', async () => {
    const X = await hang('6', [lo('A', day(10), '3'), lo('B', day(20), '3')]); await k.ok(buoc('tu-choi', await xuat(X, '4'))); expect(await o(K1)).toEqual({ A: 3, B: 3 });
    const r = await xuat(X, '6'); await k.ok(nhan(r, '2')); await k.ok(bb(r, 'sender_short', '2')); expect([await o(K1), await o(K2)]).toEqual([{ A: 1, B: 1 }, { A: 2 }]);
    await k.ok(buoc('bo-nhan', r)); expect(await o(K1)).toEqual({}); await k.ok(bb(r, 'transit_loss', '3')); expect([await o(K1), await o(K2)]).toEqual([{}, { A: 2 }]);
    await k.ok(nhan(r, '1')); expect(await o(K2)).toEqual({ A: 2, B: 1 }); await k.ok(buoc('bo-nhan', r)); await k.ok(buoc('bo-nhan', r));
    await k.ok(nhan(r, '4')); expect(await o(K2)).toEqual({ A: 3, B: 3 }); await k.ok(buoc('huy', r)); expect([await o(K1), await o(K2)]).toEqual([{ A: 3, B: 3 }, {}]);
  });

  it('phiếu trả hàng đã nhận lấy đúng lô của phiếu gốc, không lấy lô hạn gần hơn có sẵn ở kho; hai phiếu trả nối tiếp nhau', async () => {
    const X = await hang('4', [lo('B', day(20), '2'), lo('C', day(30), '2')]); await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: K2, lines: [{ item_id: X, counted: '5', lots: [lo('A', day(5), '5')] }] }));
    const r = await xuat(X, '4'); await k.ok(nhan(r, '4')); const tra = async (qty: string) => { const t = await k.ok(k.goi('ql', 'POST', `${P}/tra`, { transfer_ref: r, lines: [{ line_key: 'a', qty }] })); await k.ok(buoc('duyet-xuat', t.transfer_ref)); return t.transfer_ref as string; };
    const t1 = await tra('1'); expect(await o(K2)).toEqual({ A: 5, B: 1, C: 2 }); await tra('2'); expect(await o(K2)).toEqual({ A: 5, C: 1 });
    await k.ok(buoc('huy', t1)); expect(await o(K2)).toEqual({ A: 5, B: 1, C: 1 });
  });

  it('kho có thêm lô khác giữa chừng: bỏ biên bản lấy lại đúng lô đã quay về; phiếu trả sau trừ phần lô phiếu trả trước đã lấy', async () => {
    const dem = (kho: string, item: string, counted: string, lots: object[]) => k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho, lines: [{ item_id: item, counted, lots }] }));
    const X = await hang('6', [lo('A', day(10), '3'), lo('B', day(20), '3')]), r = await xuat(X, '5'); await k.ok(nhan(r, '4')); await k.ok(bb(r, 'sender_short', '1')); expect(await o(K1)).toEqual({ B: 2 });
    await dem(K1, X, '4', [lo('Z', day(2), '2'), lo('B', day(20), '2')]); await k.ok(buoc('bo-nhan', r)); expect(await o(K1)).toEqual({ Z: 2, B: 1 });
    const Y = await hang('4', [lo('B', day(20), '2'), lo('C', day(30), '2')]), g = await xuat(Y, '4'); await k.ok(nhan(g, '4')); const tra = async (qty: string) => k.ok(buoc('duyet-xuat', (await k.ok(k.goi('ql', 'POST', `${P}/tra`, { transfer_ref: g, lines: [{ line_key: 'a', qty }] }))).transfer_ref));
    await tra('1'); await dem(K2, Y, '4', [lo('B', day(20), '2'), lo('C', day(30), '2')]); await tra('2'); expect(await o(K2)).toEqual({ B: 1, C: 1 });
  });

  it('lô đã nhận bị bán mất rồi mới bỏ nhận: lấy lô khác đang có, không lô nào âm', async () => {
    const X = await hang('2', [lo('A', day(5), '2')]); await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: K2, lines: [{ item_id: X, counted: '3', lots: [lo('B', day(50), '3')] }] }));
    const r = await xuat(X, '2'); await k.ok(nhan(r, '2')); await k.ok(k.goi('tn', 'POST', '/kiot/ban-hang', { quay: `B${k.RUN}`, lines: [{ line_key: '1', item_id: X, qty: '1' }], payments: [{ method: 'TM', amount: '100000' }] }));
    await k.ok(buoc('bo-nhan', r)); expect(await o(K2)).toEqual({ B: 2 }); await k.ok(buoc('huy', r)); expect(await o(K1)).toEqual({ A: 1, B: 1 });
  });

  it('100 bước ngẫu nhiên có hạt giống trên ba phiếu: hàng nào cũng có lô ở kho và trên đường; huỷ hết thì kho gửi đúng từng lô như đầu', async () => {
    const X = await hang('12', [lo('A', day(5), '4'), lo('B', day(6), '4'), lo('C', null, '4')]), dau = await o(K1); let hat = Number(process.env.KIOT_SEED) || 20261227; const xong = new Set<number>(); const rnd = (m: number) => { hat = (hat * 1103515245 + 12345) % 2147483648; return Math.floor(hat / 65536) % m; };
    const song: string[] = []; const vet: string[] = [];
    for (let i = 0; i < 100; i++) {
      if (song.length < 3 && rnd(2)) { const x = await k.goi('ql', 'POST', P, { from_kho: K1, to_kho: K2, lines: [{ line_key: 'a', item_id: X, qty: String(1 + rnd(5)) }] }); vet.push(`lap ${x.statusCode}`); if (x.statusCode === 201) song.push(x.json().data.transfer_ref); continue; }
      if (!song.length) continue; const j = rnd(song.length), r = song[j]!, v = rnd(8);
      const x = await (v < 3 ? nhan(r, String(1 + rnd(3))) : v < 5 ? buoc('bo-nhan', r) : v === 5 ? bb(r, 'sender_short', '1') : v === 6 ? bb(r, 'transit_loss', '1') : buoc('huy', r)); vet.push(`${j}:${v} ${x.statusCode}`); expect([200, 400, 409], vet.join()).toContain(x.statusCode); if (x.statusCode < 300) xong.add(v);
      if (v === 7 && x.statusCode === 200) song.splice(j, 1);
      expect([(await o(K1))[''] ?? 0, (await o(K2))[''] ?? 0], vet.join()).toEqual([0, 0]);
      const lech = await pgq(`SELECT c.transfer_no FROM kiot_chuyen_kho c JOIN kiot_chuyen_kho_dong d ON d.transfer_id = c.id WHERE c.tenant_id = $1 AND d.item_id = $2 AND c.status IN ('shipped', 'receiving', 'received') AND
        d.qty_base - coalesce((SELECT sum(n.qty_base) FROM kiot_chuyen_kho_nhan n WHERE n.transfer_id = c.id AND n.cancelled_at IS NULL), 0) <> -(SELECT sum(x.qty_base) FROM kiot_lot_move x JOIN kiot_stock_move s ON s.id = x.move_id WHERE x.doc_ref = c.transfer_ref AND s.reason <> 'adjust')`, [A, X]); expect(lech, vet.join()).toEqual([]);
    }
    expect([...xong].filter((v) => v > 2).sort()).toEqual([3, 4, 5, 6, 7]); for (const r of song) await k.ok(buoc('huy', r)); expect([await o(K1), await o(K2)], vet.join()).toEqual([dau, {}]);
  }, 120_000);
});
