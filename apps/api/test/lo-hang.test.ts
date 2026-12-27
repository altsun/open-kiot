// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:09 PM Johnny Chu - Chu Hoàng Anh] L4-LO-1, L4-LO-2 — lô và hạn dùng ở quầy (ADR-0012): đếm theo lô, bán hạn gần trước, huỷ / trả / đổi về đúng lô, xuất điều chỉnh. HTTP thật trên PostgreSQL.
//   Kỳ vọng theo open-ketoan@e387cf7f4 packages/kernel/src/modules/inventory/lot.service.ts và NT-BH-125.
import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_040_000 + (Date.now() % 9000), B = A + 10_000;
type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let k: Awaited<ReturnType<typeof khung>>, K1 = '', Q1 = '', stt = 0;
const TM = (n: number) => [{ method: 'TM', amount: String(n * 100000) }];
const lo = (lot_no: string, exp_date: string | null, qty: string) => ({ lot_no, exp_date, qty });
const dem = (item: string, counted: string, lots?: object[], ten = 'ql') => k.goi(ten, 'POST', '/kiot/ton-kho/kiem-ke', { kho: K1, lines: [{ item_id: item, counted, ...(lots ? { lots } : {}) }] });
/** Mặt hàng mới đã đếm theo lô. */
const hang = async (counted: string, lots: object[]) => { const id = await k.hang('ql', `L${++stt}${k.RUN}`, K1, '0'); await k.ok(dem(id, counted, lots)); return id; };
const xem = async (n = stt) => { const r = (await k.ok(k.goi('ql', 'GET', `/kiot/ton-kho/lo?kho=${K1}&sku=L${n}${k.RUN}`))).rows[0] as O | undefined; return r && { ton: r.on_hand, khong: r.no_lot, lo: Object.fromEntries(r.lots.map((l: O) => [l.lot_no || l.exp_date, l.qty])) }; };
const ban = (item: string, qty: number, them: object = {}) => k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q1, lines: [{ line_key: '1', item_id: item, qty: String(qty) }], payments: TM(qty), ...them });
const tra = (sale_no: string, qty: string, line_key = '1') => k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q1, sale_no, reason: 'Khách trả', refund_method: 'TM', lines: [{ line_key, qty }] }));
const ma = async (r: ReturnType<typeof dem>) => { const x = await r; return `${x.statusCode} ${x.json().error?.details?.code ?? ''}`; };

beforeAll(async () => {
  k = await khung('kiotlo', { ql: { tenant: A, role: 'kiot_quan_ly' }, tn: { tenant: A, role: 'kiot_thu_ngan' }, tn2: { tenant: A, role: 'kiot_thu_ngan', branchScope: ['CN2'] }, la: { tenant: B, role: 'kiot_quan_ly' } });
  [K1, Q1] = [`K${k.RUN}`, `Q${k.RUN}`]; await k.quay(A, Q1, K1, 'CN1'); await k.quay(A, `Q2${k.RUN}`, `K2${k.RUN}`, 'CN2'); await k.quay(B, `L${k.RUN}`, K1, 'CN1');
});
afterAll(() => k?.dong());

describe('L4-LO lô và hạn dùng ở quầy', () => {
  it('mọi nơi ghi kiot_stock_move đều gọi phanLo; chỉ một tệp ghi kiot_lot_move', () => {
    const goc = new URL('../src/', import.meta.url), tep = readdirSync(goc, { recursive: true }).map(String).filter((f) => f.endsWith('.ts')).map((f) => ({ f: f.replaceAll('\\', '/'), s: readFileSync(new URL(f.replaceAll('\\', '/'), goc), 'utf8') }));
    const dem = (s: string, r: RegExp) => s.match(r)?.length ?? 0, ghi = tep.filter((x) => x.s.includes('INSERT INTO kiot_stock_move'));
    expect(ghi.map((x) => x.f).sort()).toEqual(['ban-hang/ghi.ts', 'ban-hang/kiem-ke.ts', 'ban-hang/lap-phieu-tra.ts', 'chuyen-kho/ghi.ts']);
    for (const x of ghi) expect(dem(x.s, /await phanLo\(/g), x.f).toBe(dem(x.s, /INSERT INTO kiot_stock_move/g));
    expect(tep.filter((x) => x.s.includes('INSERT INTO kiot_lot')).map((x) => x.f)).toEqual(['ton-kho/lo.ts']);
  });

  it('mặt hàng chưa từng có lô: đếm, bán, trả, huỷ không sinh dòng lô nào, không có trong tồn theo lô', async () => {
    const X = await k.hang('ql', `L${++stt}${k.RUN}`, K1, '10'), d = await k.ok(ban(X, 3)); await tra(d.sale_no, '1'); await k.ok(dem(X, '5'));
    expect(await pgq('SELECT (SELECT count(*) FROM kiot_lot WHERE item_id = $1)::int AS lo, (SELECT count(*) FROM kiot_lot_move WHERE item_id = $1)::int AS dong', [X])).toEqual([{ lo: 0, dong: 0 }]);
    expect(await xem()).toBeUndefined();
  });

  it('đếm theo lô: từng lô đúng số đếm, phần không khai là không lô; đếm lại thì lô vắng về 0, tổng tồn không đổi cũng ghi được; đếm tổng bị hụt thì trừ lô hạn gần trước', async () => {
    const X = await hang('10', [lo('A', day(30), '3'), lo('B', day(60), '4')]); expect(await xem()).toEqual({ ton: '10', khong: '3', lo: { A: '3', B: '4' } });
    await k.ok(dem(X, '10', [lo('A', day(30), '5'), lo('', day(90), '2')])); expect(await xem()).toEqual({ ton: '10', khong: '3', lo: { A: '5', [day(90)]: '2' } });
    await k.ok(dem(X, '4')); expect(await xem()).toEqual({ ton: '4', khong: '3', lo: { [day(90)]: '1' } });
    await k.ok(dem(X, '9')); expect(await xem()).toEqual({ ton: '9', khong: '8', lo: { [day(90)]: '1' } });
    await k.ok(dem(X, '9', [])); expect(await xem()).toBeUndefined();
  });

  it('đếm theo lô sai: không số không hạn, trùng lô, tổng lô vượt số đếm, ngày không có thật ⇒ 400, tồn không đổi', async () => {
    const X = await hang('5', [lo('A', null, '5')]);
    expect([await ma(dem(X, '9', [lo(' ', null, '1')])), await ma(dem(X, '9', [lo('A', null, '1'), lo(' A ', null, '1')])), await ma(dem(X, '9', [lo('A', null, '5'), lo('B', null, '4.0001')]))]).toEqual(['400 LOT_EMPTY', '400 LOT_DUPLICATE', '400 LOT_OVER_COUNTED']);
    expect((await dem(X, '9', [lo('A', '2027-02-30', '1')])).statusCode).toBe(400); expect(await xem()).toEqual({ ton: '5', khong: '0', lo: { A: '5' } });
  });

  it('bán: hạn gần trước, qua nhiều lô; hết hạn hôm nay vẫn bán, hết hạn hôm qua thì bỏ; lô không hạn sau cùng rồi tới phần không lô', async () => {
    const X = await hang('20', [lo('KH', null, '4'), lo('XA', day(300), '4'), lo('QUA', day(-1), '4'), lo('NAY', day(0), '4')]);
    await k.ok(ban(X, 6)); expect(await xem()).toEqual({ ton: '14', khong: '4', lo: { QUA: '4', XA: '2', KH: '4' } });
    await k.ok(ban(X, 5)); expect(await xem()).toEqual({ ton: '9', khong: '4', lo: { QUA: '4', KH: '1' } });
    await k.ok(ban(X, 7)); expect(await xem()).toEqual({ ton: '2', khong: '-2', lo: { QUA: '4' } }); // chỉ còn lô quá hạn: vẫn bán được, phần không lô âm (NT-BH-125)
  });

  it('trả hàng: về đúng lô đã bán, lô xuất trước trả trước, nhiều lần trả không quá phần của lô; phần bán không lô thì trả về không lô', async () => {
    const X = await hang('6', [lo('A', day(10), '2'), lo('B', day(20), '3')]), d = await k.ok(ban(X, 6)); expect(await xem()).toBeUndefined();
    await tra(d.sale_no, '1'); expect(await xem()).toEqual({ ton: '1', khong: '0', lo: { A: '1' } });
    await tra(d.sale_no, '3'); expect(await xem()).toEqual({ ton: '4', khong: '0', lo: { A: '2', B: '2' } });
    await tra(d.sale_no, '2'); expect(await xem()).toEqual({ ton: '6', khong: '1', lo: { A: '2', B: '3' } });
  });

  it('huỷ đơn chờ chuyển khoản: trả đúng các lô của đơn, kể cả khi lô khác đã đổi; đổi hàng: hàng trả về lô cũ rồi đơn mới lấy hạn gần trước', async () => {
    const X = await hang('5', [lo('A', day(10), '2'), lo('B', day(20), '3')]), d = await k.ok(ban(X, 3, { payments: [{ method: 'QR', amount: '300000' }], qr_wait: true }));
    expect(await xem()).toEqual({ ton: '2', khong: '0', lo: { B: '2' } }); await k.ok(ban(X, 1));
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${d.sale_id}/huy`, {})); expect(await xem()).toEqual({ ton: '4', khong: '0', lo: { A: '2', B: '2' } });
    const s = await k.ok(ban(X, 1)); expect(await xem()).toEqual({ ton: '3', khong: '0', lo: { A: '1', B: '2' } });
    await k.ok(k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q1, return: { sale_no: s.sale_no, reason: 'Đổi', lines: [{ line_key: '1', qty: '1' }] }, order: { lines: [{ line_key: '1', item_id: X, qty: '3' }], payments: TM(2) } }));
    expect(await xem()).toEqual({ ton: '1', khong: '0', lo: { B: '1' } });
  });

  it('hai dòng cùng mã trong một đơn lấy nối tiếp nhau; dòng nào trả về lô của dòng đó', async () => {
    const X = await hang('4', [lo('A', day(10), '1'), lo('B', day(20), '3')]);
    const d = await k.ok(ban(X, 3, { lines: [{ line_key: '1', item_id: X, qty: '1' }, { line_key: '2', item_id: X, qty: '2' }] })); expect(await xem()).toEqual({ ton: '1', khong: '0', lo: { B: '1' } });
    await tra(d.sale_no, '1', '2'); expect(await xem()).toEqual({ ton: '2', khong: '0', lo: { B: '2' } });
  });

  it('tám thu ngân bán cùng lúc: không lô nào bị lấy quá, mỗi đơn đủ lô, tổng khớp', async () => {
    const X = await hang('8', [lo('A', day(10), '3'), lo('B', day(20), '5')]), r = await Promise.all(Array.from({ length: 8 }, () => ban(X, 1))); expect(r.map((x) => x.statusCode)).toEqual(Array(8).fill(201));
    expect(await pgq("SELECT l.lot_no, count(*)::int AS n, sum(m.qty_base)::int AS q FROM kiot_lot_move m JOIN kiot_lot l ON l.id = m.lot_id WHERE m.item_id = $1 AND m.how = 'fefo' GROUP BY 1 ORDER BY 1", [X])).toEqual([{ lot_no: 'A', n: 3, q: -3 }, { lot_no: 'B', n: 5, q: -5 }]);
  });

  it('xuất điều chỉnh lấy cả lô quá hạn trước; huỷ phiếu thì về đúng lô', async () => {
    const X = await hang('5', [lo('CU', day(-5), '2'), lo('MOI', day(20), '3')]), P = '/kiot/xuat-dieu-chinh', p = await k.ok(k.goi('tn', 'POST', P, { chi_nhanh: 'CN1', reason_code: 'XHH03', lines: [{ line_key: 'a', item_id: X, qty: '3' }] }));
    expect(await xem()).toEqual({ ton: '2', khong: '0', lo: { MOI: '2' } });
    await k.ok(k.goi('ql', 'POST', `${P}/huy`, { issue_ref: p.issue_ref, reason: 'nhầm' })); expect(await xem()).toEqual({ ton: '5', khong: '0', lo: { CU: '2', MOI: '3' } });
  });

  it('tồn theo lô: hạn gần trước, có số ngày còn lại; tìm theo mã, tên; chi nhánh khác 403, cửa hàng khác không thấy; ký tự % không phải ký tự đại diện', async () => {
    const X = await hang('5', [lo('B', day(20), '1'), lo('A', day(-2), '1'), lo('C', null, '1')]), D = (ten: string, q: string) => k.goi(ten, 'GET', `/kiot/ton-kho/lo?kho=${K1}&q=${encodeURIComponent(q)}`);
    expect((await k.ok(D('tn', `hàng L${stt}`))).rows).toEqual([{ kho: K1, item_id: X, sku: `L${stt}${k.RUN}`, name: `Hàng L${stt}${k.RUN}`, unit: 'Chai', on_hand: '5', no_lot: '2',
      lots: [{ lot_no: 'A', exp_date: day(-2), qty: '1', days_left: -2 }, { lot_no: 'B', exp_date: day(20), qty: '1', days_left: 20 }, { lot_no: 'C', exp_date: null, qty: '1', days_left: null }] }]);
    expect([(await D('tn2', '')).statusCode, (await k.ok(D('la', ''))).rows, (await k.ok(D('tn', '%'))).rows]).toEqual([403, [], []]);
  });

  it('CSDL chặn: lô âm, phần lô ngược chiều hoặc quá chuyển động, dòng lô không gắn chuyển động, sửa, xoá', async () => {
    const X = await hang('5', [lo('A', day(20), '5')]); await k.ok(ban(X, 2));
    const [{ m, l }] = await pgq("SELECT m.move_id AS m, m.lot_id AS l FROM kiot_lot_move m WHERE m.item_id = $1 AND how = 'fefo'", [X]) as [{ m: string; l: string }];
    const them = (qty: string, how = 'fefo', move: string | null = m) => pgq('INSERT INTO kiot_lot_move (tenant_id, move_id, lot_id, item_id, kho, qty_base, how, doc_ref, created_by) SELECT $1, $2, $3, $4, $5, $6, $7, coalesce((SELECT source_doc_ref FROM kiot_stock_move WHERE id = $2), \'x\'), \'t\'', [A, move, l, X, K1, qty, how]);
    await expect(them('-1')).rejects.toThrow(/không khớp chuyển động/); await expect(them('1')).rejects.toThrow(/không khớp chuyển động/); await expect(them('-4', 'count', null)).rejects.toThrow(/không đủ/); await expect(them('1', 'fefo', null)).rejects.toThrow(/kiot_lot_move_dem/);
    await expect(pgq('UPDATE kiot_lot_move SET qty_base = -1 WHERE move_id = $1', [m])).rejects.toThrow(); await expect(pgq('DELETE FROM kiot_lot WHERE id = $1', [l])).rejects.toThrow();
  });

  it('Open POS đang ghi (ADR-0010): đếm theo lô chỉ nhận lần đầu kỳ của mặt hàng; đếm tổng như cũ', async () => {
    const X = await hang('5', [lo('A', day(20), '5')]), M = await k.hang('ql', `M${k.RUN}`, K1, '0');
    await pgq(`UPDATE tenants SET settings = jsonb_set(coalesce(settings, '{}'), '{kiot}', coalesce(settings->'kiot', '{}') || '{"cutover":"legacy"}') WHERE id = $1`, [A]);
    expect(await ma(dem(X, '6', [lo('A', day(20), '6')]))).toBe('409 CUTOVER_NO_SELL'); expect(await xem()).toEqual({ ton: '5', khong: '0', lo: { A: '5' } });
    await k.ok(dem(M, '6', [lo('A', day(20), '6')])); expect(await ma(dem(M, '6', []))).toBe('409 CUTOVER_NO_SELL'); await k.ok(dem(X, '5'));
  });
});
