// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:38 PM Johnny Chu - Chu Hoàng Anh] L4-LO-CHON — chọn lô cho dòng đề nghị điều chuyển và phiếu chuyển kho, HTTP thật trên PostgreSQL.
//   Kỳ vọng theo open-pos@104b3075 react/src/features/khoChuyen/ChonLo.tsx:37, RequestDetail.tsx:125 và open-ketoan@e387cf7f4 modules/de-nghi-dieu-chuyen/api/service.ts:63 (NT-BH-131).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_100_000 + (Date.now() % 9000), DN = '/kiot/de-nghi-chuyen', CK = '/kiot/chuyen-kho';
type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let k: Awaited<ReturnType<typeof khung>>, K1 = '', K2 = '', stt = 0;
const lo = (lot_no: string, exp_date: string | null, qty: string) => ({ lot_no, exp_date, qty });
const dem = (kho: string, item_id: string, counted: string, lots: object[]) => k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho, lines: [{ item_id, counted, lots }] }));
/** Mặt hàng mới: L1 hạn gần 4, L2 hạn xa 6, phần không lô 2. */
const hang = async () => { const id = await k.hang('ql', `H${++stt}${k.RUN}`, K1, '0'); await dem(K1, id, '12', [lo('L1', day(10), '4'), lo('L2', day(60), '6')]); return id; };
const o = async (kho: string) => { const r = (await k.ok(k.goi('ql', 'GET', `/kiot/ton-kho/lo?kho=${kho}&sku=H${stt}${k.RUN}`))).rows[0] as O | undefined; return r ? Object.fromEntries([...r.lots.map((l: O) => [l.lot_no, Number(l.qty)]), ...(r.no_lot === '0' ? [] : [['', Number(r.no_lot)]])]) : {}; };
const dong = (lines: O[]) => lines.map((l, i) => ({ line_key: 'abcd'[i], ...l }));
const xin = (lines: O[]) => k.goi('tn1', 'POST', DN, { to_chi_nhanh: 'CN2', lines: dong(lines) });
const chuyen = (lines: O[], them: O = {}) => k.goi('ql', 'POST', CK, { from_kho: K1, to_kho: K2, lines: dong(lines), ...them });
const b = (ten: string, url: string, than: O) => k.ok(k.goi(ten, 'POST', url, than));
const ma = async (r: ReturnType<typeof xin>) => { const x = await r, d = x.json().error?.details; return [x.statusCode, d?.code, d?.line_key, d?.have].filter((v) => v !== undefined).join(' '); };

beforeAll(async () => {
  const q = { tenant: A, role: 'kiot_quan_ly' as const };
  k = await khung('kiotlch', { ql: q, ql2: q, nhan: { ...q, branchScope: ['CN2'] }, tn1: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN1'] } });
  [K1, K2] = [`K1${k.RUN}`, `K2${k.RUN}`]; await k.quay(A, `A${k.RUN}`, K1, 'CN1'); await k.quay(A, `B${k.RUN}`, K2, 'CN2');
});
afterAll(() => k?.dong());

describe('L4-LO-CHON chọn lô trên đề nghị và phiếu chuyển kho', () => {
  it('đề nghị chọn lô hạn xa: hạn lấy theo lô, hai bên đều thấy số lô và hạn, bên nhận không thấy tồn; duyệt, xuất, nhận đều đúng lô đó; dòng để tự động thì không có trường lô và lấy hạn gần trước', async () => {
    const X = await hang(), p = await k.ok(xin([{ item_id: X, qty: '3' }, { item_id: X, qty: '5', lot_no: 'l2', note: 'gấp' }]));
    const co = { sku: `H${stt}${k.RUN}`, name: `Hàng H${stt}${k.RUN}`, unit: 'Chai', qty_base: '5', note: 'gấp', lot_no: 'L2', exp_date: day(60) };
    expect(p.lines[0]).not.toHaveProperty('lot_no'); expect(p.lines[1]).toMatchObject({ ...co, stock_at: '12' });
    expect((await k.ok(k.goi('nhan', 'GET', `${DN}/phieu/${p.request_ref}`))).lines[1]).toEqual({ line_key: 'b', item_id: X, ...co, stock_at: null });
    const d = await b('nhan', `${DN}/duyet`, { request_ref: p.request_ref }), r = d.transfer.transfer_ref, f = await k.ok(k.goi('ql', 'GET', `${CK}/phieu/${r}`));
    expect([f.status, f.lines[0].lot_no, f.lines[1].lot_no, f.lines[1].exp_date, await o(K1)]).toEqual(['draft', undefined, 'L2', day(60), { L1: 4, L2: 6, '': 2 }]);
    await b('ql', `${CK}/duyet-xuat`, { transfer_ref: r }); expect(await o(K1)).toEqual({ L1: 1, L2: 1, '': 2 }); await b('nhan', `${CK}/nhan`, { transfer_ref: r }); expect(await o(K2)).toEqual({ L1: 3, L2: 5 });
    expect((await pgq("SELECT x.how, x.qty_base::float8 AS q FROM kiot_lot_move x JOIN kiot_stock_move s ON s.id = x.move_id WHERE x.doc_ref = $1 AND s.reason = 'transfer_out' ORDER BY x.how", [r]))).toEqual([{ how: 'chosen', q: -5 }, { how: 'fefo', q: -3 }]);
    await b('ql', `${CK}/huy`, { transfer_ref: r }); expect([await o(K1), await o(K2)]).toEqual([{ L1: 4, L2: 6, '': 2 }, {}]);
  });

  it('chỉ chọn được lô còn tồn ở kho xuất: lô lạ, sai hạn, lô của kho khác, hai dòng cùng lô cộng lại vượt tồn lô ⇒ 400; gõ hạn mà không có số lô thì coi như tự động; dòng tự động nhường lô đã chọn', async () => {
    const X = await hang(); await dem(K2, X, '1', [lo('L9', day(9), '1')]); const L = (qty: string, lot_no: string, them: O = {}) => ({ item_id: X, qty, lot_no, ...them });
    expect([await ma(xin([L('1', 'KHONG')])), await ma(xin([L('1', 'L9')])), await ma(xin([L('1', 'L1', { exp_date: day(11) })])), await ma(xin([L('1', 'L1', { exp_date: null })])), await ma(xin([L('4', 'L1'), L('0.5', 'l1')])), await ma(chuyen([L('7', 'L2')]))])
      .toEqual(['400 LOT_UNKNOWN a', '400 LOT_UNKNOWN a', '400 LOT_UNKNOWN a', '400 LOT_UNKNOWN a', '400 LOT_OVER b 4', '400 LOT_OVER a 6']);
    expect((await xin([L('1', 'L1', { exp_date: '2026-02-30' })])).statusCode).toBe(400); expect((await k.ok(xin([L('1', '', { exp_date: day(60) })]))).lines[0]).not.toHaveProperty('exp_date'); expect(await o(K1)).toEqual({ L1: 4, L2: 6, '': 2 });
    // dòng tự động đứng trước không lấy mất lô mà dòng sau đã chọn
    await k.ok(chuyen([{ item_id: X, qty: '4' }, L('3', 'L1')])); expect(await o(K1)).toEqual({ L2: 3, '': 2 });
  });

  it('cùng số lô hai hạn: gửi hạn thì đúng lô đó, không gửi thì hạn gần nhất, null là lô không hạn', async () => {
    const X = await k.hang('ql', `H${++stt}${k.RUN}`, K1, '0'); await dem(K1, X, '9', [lo('S', day(40), '3'), lo('S', day(20), '3'), lo('S', null, '3')]);
    const c = async (them: O) => { const p = await k.ok(chuyen([{ item_id: X, qty: '2', lot_no: 'S', ...them }])); const q = await pgq("SELECT to_char(l.exp_date, 'YYYY-MM-DD') AS e FROM kiot_lot_move x JOIN kiot_lot l ON l.id = x.lot_id WHERE x.doc_ref = $1", [p.transfer_ref]); return [p.lines[0].exp_date, ...q.map((r) => r.e)]; };
    expect([await c({}), await c({ exp_date: day(40) }), await c({ exp_date: null })]).toEqual([[day(20), day(20)], [day(40), day(40)], [null, null]]);
  });

  it('sửa đề nghị: đổi lô, bỏ chọn về tự động; sửa phiếu nháp: đổi lô có trong nhật ký; đã xuất thì CSDL không cho đổi lô', async () => {
    const X = await hang(), p = await k.ok(xin([{ item_id: X, qty: '2', lot_no: 'L2' }])), sua = (version: number, them: O) => b('tn1', `${DN}/sua`, { request_ref: p.request_ref, version, to_chi_nhanh: 'CN2', lines: dong([{ item_id: X, qty: '2', ...them }]) });
    expect((await sua(1, { lot_no: 'L1' })).lines[0].lot_no).toBe('L1'); expect((await sua(2, {})).lines[0]).not.toHaveProperty('lot_no');
    const n = await k.ok(chuyen([{ item_id: X, qty: '2', lot_no: 'L1' }], { mode: 'draft' })); await b('ql', `${CK}/sua`, { transfer_ref: n.transfer_ref, version: 1, from_kho: K1, to_kho: K2, lines: dong([{ item_id: X, qty: '2', lot_no: 'L2' }]) });
    const nk = (await k.ok(k.goi('ql', 'GET', `${CK}/nhat-ky?chi_nhanh=CN1`))).rows.find((r: O) => r.transfer_ref === n.transfer_ref && r.version === 2);
    expect([nk.title, nk.diff, nk.detail]).toEqual(['Sửa phiếu nháp', [{ k: 'lot', sku: `H${stt}${k.RUN}`, from: `L1 · ${day(10)}`, to: `L2 · ${day(60)}` }], 'Đổi lô 1 dòng · 1 dòng hàng']);
    await b('ql2', `${CK}/duyet-xuat`, { transfer_ref: n.transfer_ref }); expect(await o(K1)).toEqual({ L1: 4, L2: 4, '': 2 });
    await expect(pgq("UPDATE kiot_chuyen_kho_dong SET lot_no = 'L1' WHERE transfer_id = (SELECT id FROM kiot_chuyen_kho WHERE transfer_ref = $1)", [n.transfer_ref])).rejects.toThrow(/phiếu nháp/);
  });

  it('lô đã chọn bị bán bớt trước lúc xuất: phần thiếu là không lô, không tự lấy lô khác; phiếu trả về vẫn theo lô đã nhận', async () => {
    const X = await hang(), n = await k.ok(chuyen([{ item_id: X, qty: '4', lot_no: 'L1' }], { mode: 'draft' }));
    await b('ql', '/kiot/ban-hang', { quay: `A${k.RUN}`, lines: [{ line_key: '1', item_id: X, qty: '3' }], payments: [{ method: 'TM', amount: '300000' }] });
    await b('ql2', `${CK}/duyet-xuat`, { transfer_ref: n.transfer_ref }); expect(await o(K1)).toEqual({ L2: 6, '': -1 }); await b('ql', `${CK}/nhan`, { transfer_ref: n.transfer_ref }); expect(await o(K2)).toEqual({ L1: 1, '': 3 });
    const t = await b('ql', `${CK}/tra`, { transfer_ref: n.transfer_ref, lines: [{ line_key: 'a', qty: '1' }] }); expect(t.lines[0]).not.toHaveProperty('lot_no');
    await b('ql2', `${CK}/duyet-xuat`, { transfer_ref: t.transfer_ref }); expect((await k.ok(k.goi('ql', 'GET', `/kiot/ton-kho/lo?kho=${K2}&sku=H${stt}${k.RUN}`))).rows).toEqual([]);
  });
});
