// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:06 PM Johnny Chu - Chu Hoàng Anh] L4-QUY-NO — tiền mặt thu nợ khách vào sổ quỹ két, khớp két phải có của ca; HTTP thật trên PostgreSQL.
//   open-pos@104b3075: thu thêm cho đơn lập phiếu thu loại 7 (class-tgs-pos-ajax-order.php:6680), sổ quỹ cộng mọi phiếu thu loại 7 trừ hình thức không phải tiền mặt, theo ngày lập (cash-fund-service.php:556–607).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

type Row = Record<string, any>;
const A = 1_150_000 + (Date.now() % 9000), B = A + 10_000, BA = '0955000011';
let k: Awaited<ReturnType<typeof khung>>;
let Q1 = '', Q2 = '';
const so = (cn = 'CN1', q = ''): Promise<Row> => k.ok(k.goi('ql', 'GET', `/kiot/quy?chi_nhanh=${cn}${q}`));
const ca = (quay = Q1): Promise<Row> => k.ok(k.goi('ql', 'GET', `/kiot/ca?quay=${quay}`));
const thu = (quay: string, payments: object[]): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/thu-no', { quay, partner_code: BA, payments }));

beforeAll(async () => {
  k = await khung('kiotqno', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, khac: { tenant: B, role: 'kiot_quan_ly' } });
  const KHO = `KQ${k.RUN}`;
  Q1 = `QN${k.RUN}`; Q2 = `QM${k.RUN}`;
  await k.quay(A, Q1, KHO, 'CN1');
  await k.quay(A, Q2, KHO, 'CN2');
  await k.quay(B, Q1, KHO, 'CN1');
  const hang = await k.hang('ql', `AO${k.RUN}`, KHO, '100');
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, reason: 'thử thu nợ' }));
  for (const quay of [Q1, Q2]) await k.ok(k.goi('ql', 'POST', '/kiot/ca/mo', { quay, opening_cash: '0' }));
  await so();
  await k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q1, lines: [{ line_key: '1', item_id: hang, qty: '8' }], payments: [{ method: 'TM', amount: '100000' }], debt: '700000', partner_name: 'Cô Ba', partner_phone: BA }));
});
afterAll(() => k?.dong());

describe('L4-QUY-NO tiền mặt thu nợ trong sổ quỹ', () => {
  it('phần bán chịu chưa vào quỹ; thu nợ bằng tiền mặt vào doanh thu tiền mặt của ngày, chuyển khoản và thẻ thì không; số dư sổ quỹ bằng két phải có của ca', async () => {
    expect((await so()).balance).toBe('100000');
    await thu(Q1, [{ method: 'TM', amount: '150000' }, { method: 'CK', amount: '50000' }, { method: 'POS', amount: '20000' }]);
    const d = await so(), c = await ca();
    expect(d).toMatchObject({ balance: '250000', summary: { cash_sale_today: '250000', cash_sale: '250000', manual_in: '0' }, entries: [] });
    expect(d.rows).toEqual([{ date: day(0), opening: '0', cash_sale: '250000', manual_in: '0', cash_refund: '0', deposit: '0', manual_out: '0', closing: '250000' }]);
    expect(c).toMatchObject({ cash_sales: '100000', cash_debt_collected: '150000', expected_cash: d.balance });
  });

  it('thu ở quầy nào thì vào quỹ chi nhánh của quầy đó, dù đơn bán ở chi nhánh khác; cửa hàng khác không thấy', async () => {
    await thu(Q2, [{ method: 'TM', amount: '80000' }]);
    expect([(await so()).balance, (await so('CN2')).balance]).toEqual(['250000', '80000']);
    expect((await ca(Q2)).expected_cash).toBe('80000');
    expect((await k.ok(k.goi('khac', 'GET', '/kiot/quy?chi_nhanh=CN1'))).balance).toBe('0');
  });

  it('đổi tiền mặt sang chuyển khoản thì sổ quỹ giảm đúng số đó, chia thì giữ lại phần tiền mặt, đổi lại thì tăng lại; luôn khớp két của ca', async () => {
    const sua = (origin_id: string, ...lines: [string, string][]) => k.ok(k.goi('ql', 'POST', '/kiot/khoan-thu/hinh-thuc', { origin_id, lines: lines.map(([method, amount]) => ({ method, amount })) }));
    const khop = async () => { const [d, c] = [await so(), await ca()]; expect(c.expected_cash).toBe(d.balance); return d.balance; };
    const ma = async (bang: string) => String((await pgq(`SELECT collection_id AS c FROM ${bang} WHERE tenant_id = $1 AND method_code = 'TM' ORDER BY id LIMIT 1`, [A]))[0]!.c);
    const [ban, no] = [await ma('kiot_sale_payment'), await ma('kiot_debt_receipt')];
    expect(await khop()).toBe('250000');
    await sua(ban, ['CK', '100000']);
    expect(await khop()).toBe('150000');
    await sua(no, ['CK', '90000'], ['TM', '60000']);
    expect(await khop()).toBe('60000');
    await sua(no, ['TM', '150000']);
    await sua(ban, ['TM', '100000']);
    expect(await khop()).toBe('250000');
  });

  it('tính theo ngày lập phiếu thu, giờ Việt Nam, không theo ngày bán; phiếu lập trước ngày mở sổ không vào, lùi ngày mở sổ thì vào', async () => {
    // hai phiếu cùng số tiền, cùng giờ vẫn là hai lần thu
    for (let i = 0; i < 2; i++) await thu(Q1, [{ method: 'TM', amount: '30000' }]);
    // 00:30 giờ Việt Nam hôm nay vẫn là hôm qua theo UTC
    const lui = (gio: string) => pgq('UPDATE kiot_debt_receipt SET created_at = $2::timestamptz WHERE tenant_id = $1 AND amount = 30000', [A, gio], true);
    await lui(`${day(0)}T00:30:00+07:00`);
    expect((await so()).rows.map((r: Row) => [r.date, r.cash_sale])).toEqual([[day(0), '310000']]);
    await lui(`${day(-1)}T23:30:00+07:00`);
    expect((await so()).balance).toBe('250000');
    await k.ok(k.goi('ql', 'PUT', '/kiot/quy/cai-dat', { chi_nhanh: 'CN1', open_date: day(-1) }));
    const d = await so();
    expect([d.balance, d.rows.map((r: Row) => [r.date, r.cash_sale])]).toEqual(['310000', [[day(0), '250000'], [day(-1), '60000']]]);
  });
});
