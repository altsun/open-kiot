// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 02:18 PM Johnny Chu - Chu Hoàng Anh] L2-TQ — trả hàng của đơn có quà theo chương trình: bán qua khuyến mại thật rồi trả từng phần. API thật trên PostgreSQL thử.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_050_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', KHO = '', AO = '', BUT = '', QUA = '';
type Row = Record<string, any>;
const dong = (item: string, qty: string, key: string, them: object = {}) => ({ line_key: key, item_id: item, qty, ...them });
const tra = (sale_no: string, ...ls: [string, string][]) => k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no, reason: 'Khách đổi ý', lines: ls.map(([line_key, qty]) => ({ line_key, qty })) });
const thieu = async (r: ReturnType<typeof tra>) => { const x = await r, d = x.json().error?.details; return [x.statusCode, d?.code, d?.gifts]; };
const ton = async (item: string) => Number((await pgq('SELECT qty_base::float8 AS q FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2 AND kho = $3', [A, item, KHO]))[0]!.q);
async function banCoQua(lines: object[], tong: string): Promise<Row> {
  const g = await k.ok(k.goi('ql', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines, promo: {} }));
  return k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines, payments: [{ method: 'TM', amount: tong }], promo: { selected: [g.promo.rows[0].key] } }));
}

beforeAll(async () => {
  k = await khung('kiottq', { ql: { tenant: A, role: 'kiot_quan_ly' } });
  Q = `TQ${k.RUN}`; KHO = `KQ${k.RUN}`;
  await k.quay(A, Q, KHO, 'CN1');
  [AO, BUT, QUA] = [await k.hang('ql', `AO${k.RUN}`, KHO, '1000', [{ unit: 'Hộp', ratio: 10 }]), await k.hang('ql', `BUT${k.RUN}`, KHO, '1000'), await k.hang('ql', `QUA${k.RUN}`, KHO, '1000')];
  await k.ok(k.goi('ql', 'POST', '/kiot/khuyen-mai', { code: 'M2T1', name: 'Mua 2 tặng 1', kind: 'buy_get', active: true, allow_stack: false, rules: [{ type: 'buy_get', buy: [{ item_id: AO, qty: '2' }], gifts: [{ item_id: QUA, qty: 1 }] }] }));
});
afterAll(() => k?.dong());

describe('L2-TQ trả hàng có quà theo chương trình', () => {
  it('mua 4 tặng 2: màn trả thấy quà của chương trình nào; trả 1 phải kèm 1 quà, trả tiếp 2 kèm quà còn lại; tiền hoàn chỉ của hàng mua, quà về kho', async () => {
    const s = await banCoQua([dong(AO, '4', '1'), dong(BUT, '1', '2')], '500000');
    const cb = async (): Promise<Row[]> => (await k.ok(k.goi('ql', 'GET', `/kiot/tra-hang/chuan-bi?sale_no=${s.sale_no}`))).lines;
    expect((await cb()).map((l) => [l.line_key, l.unit_ratio, l.gift && [l.gift.program_name, l.gift.main_items]])).toEqual([['1', '1', null], ['2', '1', null], ['KM-1', '1', ['Mua 2 tặng 1', [AO]]]]);
    expect(await thieu(tra(s.sale_no, ['1', '1']))).toEqual([400, 'RETURN_GIFT_REQUIRED', [{ line_key: 'KM-1', qty: '1' }]]);
    expect((await cb())[0]!.returned_qty).toBe('0'); // từ chối thì không ghi gì
    const q0 = await ton(QUA);
    expect((await k.ok(tra(s.sale_no, ['1', '1'], ['KM-1', '1']))).total).toBe('100000');
    expect((await ton(QUA)) - q0).toBe(1);
    expect((await k.ok(tra(s.sale_no, ['2', '1']))).total).toBe('100000'); // hàng ngoài chương trình: không đòi quà
    expect(await thieu(tra(s.sale_no, ['1', '2']))).toEqual([400, 'RETURN_GIFT_REQUIRED', [{ line_key: 'KM-1', qty: '1' }]]);
    await k.ok(tra(s.sale_no, ['1', '2'], ['KM-1', '1']));
    expect((await k.ok(tra(s.sale_no, ['1', '1']))).sale_status).toBe('returned');
  });

  it('bán lẫn hộp và lẻ: tỉ lệ theo ĐVT gốc; đổi hàng cũng đòi quà và không ghi gì khi thiếu', async () => {
    const s = await banCoQua([dong(AO, '1', '1', { unit: 'Hộp' }), dong(AO, '2', '2')], '1200000'); // 12 chiếc ⇒ 6 quà
    expect(await thieu(tra(s.sale_no, ['2', '2']))).toEqual([400, 'RETURN_GIFT_REQUIRED', [{ line_key: 'KM-1', qty: '1' }]]);
    expect(await thieu(tra(s.sale_no, ['1', '1']))).toEqual([400, 'RETURN_GIFT_REQUIRED', [{ line_key: 'KM-1', qty: '5' }]]);
    const n = async () => (await pgq('SELECT count(*)::int AS n FROM kiot_return WHERE tenant_id = $1', [A]))[0]!.n, n0 = await n();
    const doi = (lines: object[]) => k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q, return: { sale_no: s.sale_no, reason: 'Đổi loại', lines }, order: { lines: [dong(BUT, '2', '1')], payments: [] } });
    expect(await thieu(doi([{ line_key: '2', qty: '2' }]))).toEqual([400, 'RETURN_GIFT_REQUIRED', [{ line_key: 'KM-1', qty: '1' }]]);
    expect(await n()).toBe(n0);
    await k.ok(doi([{ line_key: '2', qty: '2' }, { line_key: 'KM-1', qty: '1' }]));
  });

  it('quà theo tổng đơn: chương trình có phạm vi mã thì chỉ xét các mã đó, không có thì xét cả đơn', async () => {
    const p = (await k.ok(k.goi('ql', 'GET', '/kiot/khuyen-mai?q=M2T1'))).items[0];
    const doi = (active: boolean, version: number) => k.ok(k.goi('ql', 'POST', '/kiot/khuyen-mai', { id: p.id, version, code: 'M2T1', name: 'Mua 2 tặng 1', kind: 'buy_get', active, allow_stack: false, rules: p.rules }));
    await doi(false, p.version);
    for (const [code, options, keo] of [['TONGPV', { min_order_total: '200000', scope_items: [AO] }, false], ['TONGDON', { min_order_total: '200000' }, true]] as const) {
      const t = await k.ok(k.goi('ql', 'POST', '/kiot/khuyen-mai', { code, name: code, kind: 'order_gift', active: true, allow_stack: false, options, rules: [{ type: 'order_gift', gifts: [{ item_id: QUA, qty: 1 }] }] }));
      const s = await banCoQua([dong(AO, '1', '1'), dong(BUT, '1', '2')], '200000');
      expect([code, (await thieu(tra(s.sale_no, ['1', '1'])))[1]]).toEqual([code, 'RETURN_GIFT_REQUIRED']);
      const r = await tra(s.sale_no, ['2', '1']);
      expect([code, r.json().error?.details?.code]).toEqual([code, keo ? 'RETURN_GIFT_REQUIRED' : undefined]);
      await k.ok(k.goi('ql', 'POST', `/kiot/khuyen-mai/${t.id}/luu-tru`, {}));
    }
    await doi(true, p.version + 1);
  });

  it('chương trình sửa sau khi bán không đổi luật trả của đơn cũ', async () => {
    const s = await banCoQua([dong(AO, '2', '1'), dong(BUT, '1', '2')], '300000');
    const p = (await k.ok(k.goi('ql', 'GET', '/kiot/khuyen-mai?q=M2T1'))).items[0];
    await k.ok(k.goi('ql', 'POST', '/kiot/khuyen-mai', { id: p.id, version: p.version, code: 'M2T1', name: 'Đổi sang bút', kind: 'buy_get', active: true, allow_stack: false, rules: [{ type: 'buy_get', buy: [{ item_id: BUT, qty: '1' }], gifts: [{ item_id: QUA, qty: 1 }] }] }));
    await k.ok(tra(s.sale_no, ['2', '1']));
    expect((await thieu(tra(s.sale_no, ['1', '1'])))[1]).toBe('RETURN_GIFT_REQUIRED');
  });
});
