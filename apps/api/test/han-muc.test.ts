// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 02:49 PM Johnny Chu - Chu Hoàng Anh] L2-KM4 — hạn mức số lượng của chương trình khuyến mại qua API thật trên PostgreSQL thử: kẹp khi báo giá, đếm sau khi bán, hai quầy cùng lấy phần cuối.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 970000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', Q2 = '', KHO = '', AO = '', QUA = '';
type Row = Record<string, any>;
const luu = (code: string, kind: string, rules: object[], limits: object, them: object = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/khuyen-mai', { code, name: `CT ${code}`, kind, active: true, rules, options: { limits }, ...them }));
const giam = (limits: object) => luu('HMG', 'percent', [{ type: 'percent', item_id: AO, pct: '10' }], limits);
const tang = (limits: object) => luu('HMQ', 'buy_get', [{ type: 'buy_get', buy: [{ item_id: AO, qty: '1' }], gifts: [{ item_id: QUA, qty: 1 }] }], limits);
const dong = (qty: string, unit?: string) => [{ line_key: '1', item_id: AO, qty, ...(unit ? { unit } : {}) }];
const gia = (lines: object[], quay = Q, promo: object = {}): Promise<Row> => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang/bao-gia', { quay, lines, promo }));
const chot = (g: Row, lines: object[], quay = Q) => k.goi('tn', 'POST', '/kiot/ban-hang', { quay, lines, payments: [{ method: 'TM', amount: g.totals.total }], promo: { selected: g.promo.selected, fingerprint: g.promo.fingerprint } });
const ban = async (lines: object[], quay = Q): Promise<Row> => k.ok(chot(await gia(lines, quay), lines, quay));
const xem = async (code: string): Promise<Row> => (await k.ok(k.goi('ql', 'GET', `/kiot/khuyen-mai?q=${code}`))).items[0];
const traHet = (s: Row, quay = Q) => k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay, sale_no: s.sale_no, reason: 'Khách trả', lines: s.lines.map((l: Row) => ({ line_key: l.line_key, qty: l.qty })) }));

beforeAll(async () => {
  k = await khung('kiothm', { ql: { tenant: A, role: 'kiot_quan_ly' }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  Q = `HM${k.RUN}`; Q2 = `HN${k.RUN}`; KHO = `HK${k.RUN}`;
  await k.quay(A, Q, KHO, 'CN1');
  await k.quay(A, Q2, KHO, 'CN2');
  AO = await k.hang('ql', `AO${k.RUN}`, KHO, '1000', [{ unit: 'Hộp', ratio: 10 }]);
  QUA = await k.hang('ql', `QUA${k.RUN}`, KHO, '1000');
});
afterEach(async () => { await pgq('UPDATE kiot_khuyen_mai SET archived_at = now(), active = false WHERE tenant_id = $1 AND archived_at IS NULL', [A]); });
afterAll(() => k?.dong());

describe('L2-KM4 hạn mức số lượng của chương trình', () => {
  it('hàng được giảm: tổng 5, bán 3 còn 2; đơn sau chỉ 2 được giảm; hết thì bán giá thường; trả cả đơn thì được dùng lại', async () => {
    const p = await giam({ discount_qty: { total: '5' }, budget: '40000' });
    await ban(dong('3'));
    const g = await gia(dong('4'));
    expect([g.lines[0].discount_gross, g.totals.total, g.promo.applied[0].discount]).toEqual(['20000', '380000', '20000']);
    expect(g.promo.limits).toEqual([{ program_id: p.id, code: 'HMG', dropped: false, text: 'Chương trình HMG hết hạn mức, còn giảm 2 sản phẩm (phần còn lại giá thường)' }]);
    const s = await k.ok(chot(g, dong('4')));
    expect(s.promotions).toMatchObject([{ line_key: '1', discount: '20000' }]);
    expect(await xem('HMG')).toMatchObject({ used_total: 2, used_discount_qty: '5', used_gift_qty: '0', used_discount: '50000', budget_level: 'over' });
    const het = await gia(dong('1'));
    expect([het.totals.total, het.promo.applied, het.promo.limits[0].text]).toEqual(['100000', [], 'Chương trình HMG hết hạn mức, không áp cho đơn này']);
    await traHet(s);
    expect((await gia(dong('4'))).totals.total).toBe('380000');
  });

  it('quà: mức mỗi cửa hàng và mức riêng; đếm theo cửa hàng; trả cả đơn thì trả lại phần đã dùng', async () => {
    await tang({ gift: { per_shop: '3', shops: { CN2: '1' } } });
    const key = (await gia(dong('2'))).promo.rows[0].key as string, chon = { selected: [key] };
    const qua = async (qty: string, quay = Q) => (await gia(dong(qty), quay, chon)).promo.gifts.map((x: Row) => [x.qty, x.entitled, x.cut]);
    expect([await qua('5'), await qua('5', Q2), await qua('3')]).toEqual([[['3', '5', 'limit']], [['1', '5', 'limit']], [['3', '3', '']]]);
    const g = await gia(dong('2'), Q, chon), s = await k.ok(chot(g, dong('2')));
    expect([await qua('5'), await qua('5', Q2)]).toEqual([[['1', '5', 'limit']], [['1', '5', 'limit']]]);
    await traHet(s);
    expect(await qua('5')).toEqual([['3', '5', 'limit']]);
  });

  it('bán theo hộp đếm theo ĐVT gốc: còn 15 thì 1 hộp rưỡi được giảm', async () => {
    await giam({ discount_qty: { total: '15' } });
    const g = await gia(dong('2', 'Hộp'));
    expect([g.lines[0].discount_gross, g.totals.total]).toEqual(['150000', '1850000']);
  });

  it('combo theo bộ: còn 3 mà mỗi bộ 2 món thì giữ trọn 1 bộ, bill in 1 bộ', async () => {
    await luu('HMC', 'bundle_combo', [{ type: 'bundle', code: 'B', name: 'Áo + quà', items: [{ item_id: AO, qty: '1' }, { item_id: QUA, qty: '1' }], price: '150000' }], { discount_qty: { total: '3' } });
    const g = await gia([...dong('2'), { line_key: '2', item_id: QUA, qty: '2' }]);
    expect([g.totals.total, g.bundles.groups.map((b: Row) => [b.times, b.parts.map((x: Row) => x.qty)])]).toEqual(['350000', [[1, ['1', '1']]]]);
  });

  it('phần cuối: hai quầy chốt cùng lúc thì chỉ một đơn được giảm, quầy kia phải báo giá lại', async () => {
    await giam({ discount_qty: { total: '2' } });
    for (let i = 0; i < 3; i++) {
      const [a, b] = [await gia(dong('2')), await gia(dong('2'), Q2)];
      const r = await Promise.all([chot(a, dong('2')), chot(b, dong('2'), Q2)]);
      expect(r.map((x) => x.statusCode).sort()).toEqual([201, 409]);
      expect(r.find((x) => x.statusCode === 409)!.json().error.details.code).toBe('PROMO_CHANGED');
      expect((await xem('HMG')).used_discount_qty).toBe('2');
      const w = r.findIndex((x) => x.statusCode === 201);
      await traHet(r[w]!.json().data, w ? Q2 : Q);
    }
  });

  it('đơn chờ tiền giữ phần đã dùng, huỷ thì trả lại', async () => {
    await giam({ discount_qty: { total: '2' } });
    const g = await gia(dong('2')), s = await k.ok(k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q, lines: dong('2'), qr_wait: true, payments: [{ method: 'QR', amount: g.totals.total }], promo: { selected: g.promo.selected, fingerprint: g.promo.fingerprint } }));
    expect([s.sale_status, (await xem('HMG')).used_discount_qty]).toEqual(['awaiting_payment', '2']);
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${s.sale_id}/huy`, {}));
    expect([(await xem('HMG')).used_discount_qty, (await gia(dong('2'))).totals.total]).toEqual(['0', '180000']);
  });

  it('quà món rẻ nhất tách từ hàng khách mua: hạn mức quà không chặn, không tính vào số quà đã tặng', async () => {
    const p = await luu('HMR', 'cheapest_free', [{ type: 'cheapest_free', items: [AO], required: 3, gift_qty: 1 }], { gift: { total: '0' } }), promo = { selected: [`cheapest:${p.id}`] };
    const g = await gia(dong('3'), Q, promo);
    expect([g.totals.total, g.promo.limits]).toEqual(['200000', []]);
    await k.ok(chot(g, dong('3')));
    expect(await xem('HMR')).toMatchObject({ used_total: 1, used_gift_qty: '0' });
  });
});
