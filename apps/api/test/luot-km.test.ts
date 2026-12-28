// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 09:07 AM Johnny Chu - Chu Hoàng Anh] L1-LUOT-KM — hạn mức lượt của chương trình khuyến mại qua API thật trên PostgreSQL thử: đếm theo cửa hàng và theo khách, báo lúc báo giá, từ chối lúc chốt, hai quầy cùng lấy lượt cuối.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 990000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', Q1 = '', Q2 = '', AO = '';
type Row = Record<string, any>;
const luu = (uses: object, them: object = {}) => k.goi('ql', 'POST', '/kiot/khuyen-mai', { code: 'LUOT', name: 'Giảm có lượt', kind: 'percent', active: true, rules: [{ type: 'percent', item_id: AO, pct: '10' }], options: { limits: { uses } }, ...them });
const dong = [{ line_key: '1', item_id: '', qty: '1' }];
const gia = (quay = Q, them: object = {}): Promise<Row> => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang/bao-gia', { quay, lines: dong, promo: {}, ...them }));
const chot = (g: Row, quay = Q, them: object = {}) => k.goi('tn', 'POST', '/kiot/ban-hang', { quay, lines: dong, payments: [{ method: 'TM', amount: g.totals.total }], promo: { selected: g.promo.selected, fingerprint: g.promo.fingerprint }, ...them });
const ban = async (quay = Q, them: object = {}): Promise<Row> => k.ok(chot(await gia(quay, them), quay, them));
const het = async (quay = Q, them: object = {}) => (await gia(quay, them)).promo.spent.map((s: Row) => [s.code, s.scope, s.used, s.quota]);

beforeAll(async () => {
  k = await khung('kiotluot', { ql: { tenant: A, role: 'kiot_quan_ly' }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  Q = `LA${k.RUN}`; Q1 = `LB${k.RUN}`; Q2 = `LC${k.RUN}`;
  const kho = `LK${k.RUN}`;
  await k.quay(A, Q, kho, 'CN1');
  await k.quay(A, Q1, kho, 'CN1');
  await k.quay(A, Q2, kho, 'CN2');
  AO = await k.hang('ql', `LAO${k.RUN}`, kho, '1000');
  dong[0]!.item_id = AO;
});
afterEach(async () => { await pgq('UPDATE kiot_khuyen_mai SET archived_at = now(), active = false WHERE tenant_id = $1 AND archived_at IS NULL', [A]); });
afterAll(() => k?.dong());

describe('L1-LUOT-KM hạn mức lượt của chương trình', () => {
  it('mỗi cửa hàng hai đơn, một cửa hàng riêng một đơn: hết lượt thì báo giá nêu rõ và máy chủ không nhận đơn còn áp; bỏ chương trình thì bán được', async () => {
    const p = await k.ok(luu({ per_shop: 2, shops: { CN2: 1 } }));
    expect(await het()).toEqual([]);
    await ban();
    await ban(Q1); // quầy khác cùng cửa hàng đếm chung
    await ban(Q2);
    const g = await gia();
    expect(g.promo.spent).toEqual([{ program_id: p.id, code: 'LUOT', scope: 'shop', quota: 2, used: 2, text: 'Khuyến mại LUOT đã hết lượt ở cửa hàng (đã dùng 2/2). Bỏ khuyến mại đó khỏi đơn hoặc chọn khuyến mại khác rồi thanh toán lại' }]);
    expect([g.totals.total, await het(Q2)]).toEqual(['90000', [['LUOT', 'shop', 1, 1]]]);
    const r = await chot(g);
    expect([r.statusCode, r.json().error.details.code, r.json().error.message]).toEqual([409, 'PROMO_QUOTA', g.promo.spent[0].text]);
    const bo = await gia(Q, { promo: { selected: [], auto_select: false } });
    expect([bo.totals.total, bo.promo.spent]).toEqual(['100000', []]);
    await k.ok(chot(bo));
    expect(Number((await pgq('SELECT count(*)::int AS n FROM kiot_sale_khuyen_mai WHERE tenant_id = $1 AND program_id = $2', [A, p.id]))[0]!.n)).toBe(3);
  });

  it('huỷ đơn chờ tiền hoặc trả cả đơn thì được lại lượt; đơn chờ tiền đang giữ lượt', async () => {
    await k.ok(luu({ per_shop: 1 }));
    const s = await ban();
    expect(await het()).toEqual([['LUOT', 'shop', 1, 1]]);
    await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, reason: 'Khách trả', lines: [{ line_key: '1', qty: '1' }] }));
    expect(await het()).toEqual([]);
    const g = await gia(), cho = await k.ok(chot(g, Q, { payments: [{ method: 'QR', amount: g.totals.total }], qr_wait: true }));
    expect(await het()).toEqual([['LUOT', 'shop', 1, 1]]);
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${cho.sale_id}/huy`, {}));
    expect(await het()).toEqual([]);
  });

  it('mỗi khách một lần ở mọi cửa hàng; khách khác và khách lẻ không bị giới hạn', async () => {
    await k.ok(luu({ per_customer: 1 }));
    const ba = { partner_phone: '0966000001', partner_name: 'Chị Ba' };
    await ban(Q, ba);
    expect(await het(Q2, ba)).toEqual([['LUOT', 'customer', 1, 1]]);
    expect((await gia(Q2, ba)).promo.spent[0].text).toContain('đã hết lượt của khách này (đã dùng 1/1)');
    expect([await het(Q2, { partner_phone: '0966000002' }), await het()]).toEqual([[], []]);
    await ban(); await ban();
    expect(await het()).toEqual([]);
  });

  it('hai quầy cùng chốt lượt cuối: một đơn được, đơn kia bị từ chối', async () => {
    await k.ok(luu({ per_shop: 1 }));
    const [a, b] = [await gia(Q), await gia(Q1)];
    const r = await Promise.all([chot(a, Q), chot(b, Q1)]);
    expect(r.map((x) => x.statusCode).sort()).toEqual([201, 409]);
    expect(r.find((x) => x.statusCode === 409)!.json().error.details.code).toBe('PROMO_QUOTA');
  });

  it('khai lượt sai khuôn thì không lưu; hạn mức 0 là chưa dùng đã hết', async () => {
    for (const x of [{ per_shop: -1 }, { per_shop: 1.5 }, { shops: { 'cn 1': 1 } }, { total: 5 }]) expect((await luu(x)).statusCode).toBe(400);
    await k.ok(luu({ per_shop: 5, shops: { CN1: 0 } }));
    expect([await het(), await het(Q2)]).toEqual([[['LUOT', 'shop', 0, 0]], []]);
  });
});
