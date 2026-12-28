// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:11 PM Johnny Chu - Chu Hoàng Anh] L2-KM2 — khuyến mại trong báo giá và chốt đơn: máy chủ tính lại, quà trừ tồn, lượt mã giảm giá, chụp theo đơn. API thật trên PostgreSQL thử.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 950000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', Q2 = '', KHO = '', AO = '', BUT = '', QUA = '';
type Row = Record<string, any>;
const NEN = { active: true, allow_stack: false };
const luu = (body: object, ten = 'ql') => k.goi(ten, 'POST', '/kiot/khuyen-mai', { ...NEN, ...body });
const ct = async (code: string, kind: string, rules: object[], them: object = {}): Promise<Row> => k.ok(luu({ code, name: `CT ${code}`, kind, rules, ...them }));
const tat = (id: string) => k.ok(k.goi('ql', 'POST', `/kiot/khuyen-mai/${id}/luu-tru`, {}));
const dong = (item: string, qty = '1', key = '1', them: object = {}) => ({ line_key: key, item_id: item, qty, ...them });
const gia = (lines: object[], promo: object | null = {}, them: object = {}): Promise<Row> => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines, ...(promo ? { promo } : {}), ...them }));
const ban = (lines: object[], tong: string, promo: object, them: object = {}) => k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q, lines, payments: tong === '0' ? [] : [{ method: 'TM', amount: tong }], promo, ...them });
const ton = async (item: string) => String((await pgq('SELECT qty_base::float8 AS q FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2 AND kho = $3', [A, item, KHO]))[0]!.q);
const loi = async (r: ReturnType<typeof ban>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code]; };
const tien = (g: Row) => g.lines.map((l: Row) => [l.line_key, l.qty, l.discount_gross, l.gross, l.is_gift]);

beforeAll(async () => {
  k = await khung('kiotkm', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  Q = `KM${k.RUN}`; Q2 = `KN${k.RUN}`; KHO = `KK${k.RUN}`;
  await k.quay(A, Q, KHO, 'CN1');
  await k.quay(A, Q2, KHO, 'CN2');
  AO = await k.hang('ql', `AO${k.RUN}`, KHO, '1000');
  BUT = await k.hang('ql', `BUT${k.RUN}`, KHO, '1000', [{ unit: 'Hộp', ratio: 10 }]);
  QUA = await k.hang('ql', `QUA${k.RUN}`, KHO, '5');
  await pgq("UPDATE kiot_gia SET gia = 30000 WHERE tenant_id = $1 AND item_id = $2", [A, BUT]);
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { manual_promo_all: true, reason: 'thử khuyến mại' }));
});
afterEach(async () => { await pgq('UPDATE kiot_khuyen_mai SET archived_at = now(), active = false WHERE tenant_id = $1 AND archived_at IS NULL', [A]); });
afterAll(() => k?.dong());

describe('L2-KM2 giảm giá', () => {
  it('máy tự chọn chương trình giảm %; bán xong đơn giữ giá, khoản giảm và chương trình theo dòng', async () => {
    const p = await ct('AO10', 'percent', [{ type: 'percent', item_id: AO, pct: '10' }]);
    expect((await gia([dong(AO, '3')], null)).totals.total).toBe('300000'); // màn cũ không gửi promo: giá như trước
    const g = await gia([dong(AO, '3'), dong(BUT, '1', '2')]);
    expect([g.totals.total, tien(g)]).toEqual(['300000', [['1', '3', '30000', '270000', false], ['2', '1', '0', '30000', false]]]);
    expect(g.promo).toMatchObject({ selected: [`discount:${p.id}:AO${k.RUN}`], applied: [{ program_id: p.id, code: 'AO10', discount: '30000', via_coupon: false }], coupon_errors: [], gifts: [] });
    const s = await k.ok(ban([dong(AO, '3'), dong(BUT, '1', '2')], '300000', { selected: g.promo.selected, fingerprint: g.promo.fingerprint }));
    const muc = [{ line_key: '1', program_id: p.id, code: 'AO10', name: 'CT AO10', via_coupon: false, discount: '30000', gift: false }];
    expect(s.promotions).toEqual(muc);
    await k.ok(luu({ id: p.id, version: 1, code: 'AO10', name: 'Tên mới', kind: 'percent', rules: [{ type: 'percent', item_id: AO, pct: '50' }] }));
    const d = await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${s.sale_id}`)); // sửa chương trình không đổi đơn cũ
    expect([d.promotions, d.totals.total, d.lines[0].discount_gross]).toEqual([muc, '300000', '30000']);
    await tat(p.id);
  });

  it('bỏ chọn thì không giảm; dòng giảm tay không nhận khuyến mại nhưng vẫn tính vào tổng đơn; đơn tối thiểu xét trên tổng đó', async () => {
    const p = await ct('TOITHIEU', 'percent', [{ type: 'percent', item_id: AO, pct: '10' }, { type: 'percent', item_id: BUT, pct: '50' }], { options: { min_order_total: '150000' } });
    expect((await gia([dong(AO)])).promo.rows).toEqual([]);
    const g = await gia([dong(AO), dong(BUT, '2', '2', { discount_gross: '5000', manual_reason: 'Khách quen' })]);
    expect(tien(g)).toEqual([['1', '1', '10000', '90000', false], ['2', '2', '5000', '55000', false]]);
    const bo = await gia([dong(AO, '2')], { selected: [], auto_select: false });
    expect([bo.totals.total, bo.promo.rows[0].selected, bo.promo.applied]).toEqual(['200000', false, []]);
    await tat(p.id);
  });

  it('giá cố định, giảm tiền theo bộ, combo nhóm, loại hỗn hợp đi hết đường từ lưu tới báo giá', async () => {
    const thu = async (code: string, kind: string, rules: object[], lines: object[], tong: string) => {
      const p = await ct(code, kind, rules), g = await gia(lines);
      expect([code, g.totals.total]).toEqual([code, tong]);
      await tat(p.id);
    };
    await thu('GIACD', 'fixed_price', [{ type: 'fixed_price', item_id: AO, price: '80000', min_qty: 2 }], [dong(AO, '2')], '160000');
    await thu('BO', 'percent', [{ type: 'percent', item_id: BUT, unit: 'Hộp', amount: '50000' }], [dong(BUT, '25')], '650000');
    await thu('DVTHOA', 'percent', [{ type: 'percent', item_id: BUT, unit: ' hộp ', amount: '50000' }], [dong(BUT, '25')], '650000');
    await thu('DVTLA', 'percent', [{ type: 'percent', item_id: BUT, unit: 'Thùng', amount: '50000' }], [dong(BUT, '25')], '750000');
    await thu('TRAN', 'percent', [{ type: 'percent', item_id: AO, pct: '50', max_discount: '20000', max_mode: 'unit' }], [dong(AO, '3')], '240000');
    await thu('COMBO', 'pool_combo', [{ type: 'pool_combo', items: [AO, BUT], tiers: [{ min_qty: 1, pct: '5' }], combo_pct: '20' }], [dong(AO), dong(BUT, '1', '2')], '104000');
    await thu('BAC', 'pool_combo', [{ type: 'pool_combo', items: [AO, BUT], tiers: [{ min_qty: 1, pct: '5' }], combo_pct: '20' }], [dong(AO)], '95000');
    await thu('HON', 'mixed', [{ type: 'fixed_price', item_id: AO, price: '90000' }, { type: 'percent', item_id: BUT, pct: '10' }], [dong(AO), dong(BUT, '1', '2')], '117000');
  });
});

describe('L2-KM2 quà', () => {
  it('mua 2 tặng 1: thu ngân chọn mới có quà; quà là dòng giá 0, trừ tồn, không cần lý do; hạ được số quà', async () => {
    const p = await ct('M2T1', 'buy_get', [{ type: 'buy_get', buy: [{ item_id: AO, qty: '2' }], gifts: [{ item_id: QUA, qty: 1 }] }]);
    const chua = await gia([dong(AO, '4')]);
    expect([chua.lines.length, chua.promo.rows[0]]).toMatchObject([1, { type: 'gift', gift_qty: '2', selected: false, item_name: `Hàng QUA${k.RUN}`, item_id: QUA, gift_ratio: '1' }]); // item_id, gift_ratio: L2-KHO-QUA-BAN
    const key = chua.promo.rows[0].key as string;
    const g = await gia([dong(AO, '4')], { selected: [key] });
    expect(tien(g)).toEqual([['1', '4', '0', '400000', false], ['KM-1', '2', '0', '0', true]]);
    expect(g.promo.gifts).toMatchObject([{ key, line_key: 'KM-1', qty: '2', entitled: '2', cut: '' }]);
    const [a0, q0] = [await ton(AO), await ton(QUA)];
    const thieu = (await ban([dong(AO, '4')], '400000', { selected: [key], gift_qty: { [key]: 1 }, gift_reason: { [key]: '   ' } })).json();
    expect(thieu.error).toMatchObject({ details: { code: 'GIFT_REASON_REQUIRED', gift_keys: [key] } });
    const s = await k.ok(ban([dong(AO, '4')], '400000', { selected: [key], gift_qty: { [key]: 1 }, gift_reason: { [key]: ' Quầy còn một chiếc lành ' } }));
    const ghi = [{ program_id: p.id, code: 'M2T1', name: 'CT M2T1', sku: `QUA${k.RUN}`, item_name: `Hàng QUA${k.RUN}`, unit: expect.any(String), entitled: '2', given: '1', reason: 'Quầy còn một chiếc lành' }];
    expect(s.gift_shortfalls).toEqual(ghi);
    expect((await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${encodeURIComponent(s.sale_id)}`))).gift_shortfalls).toEqual(ghi);
    expect(s.promotions).toEqual([{ line_key: 'KM-1', program_id: p.id, code: 'M2T1', name: 'CT M2T1', via_coupon: false, discount: '0', gift: true }]);
    expect([Number(a0) - Number(await ton(AO)), Number(q0) - Number(await ton(QUA))]).toEqual([4, 1]);
    expect(await pgq('SELECT main_items FROM kiot_sale_khuyen_mai WHERE tenant_id = $1 AND program_id = $2', [A, p.id])).toEqual([{ main_items: [AO] }]);
    // quà vượt tồn (còn 4, kho khác còn 100 không tính): cắt theo tồn
    await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: `KX${k.RUN}`, lines: [{ item_id: QUA, counted: '100' }] }));
    expect((await gia([dong(AO, '20')], { selected: [key] })).promo.gifts).toMatchObject([{ qty: '4', entitled: '10', cut: 'stock' }]);
    await tat(p.id);
  });

  it('mua 3 tặng món rẻ nhất: tách khỏi chính dòng bán, tổng số lượng không đổi', async () => {
    const p = await ct('RE', 'cheapest_free', [{ type: 'cheapest_free', items: [AO, BUT], required: 3, gift_qty: 1 }]);
    const key = `cheapest:${p.id}`, lines = [dong(AO, '1'), dong(BUT, '2', '2')];
    const g = await gia(lines, { selected: [key] });
    expect(tien(g)).toEqual([['1', '1', '0', '100000', false], ['2', '1', '0', '30000', false], ['KM-1', '1', '0', '0', true]]);
    const t0 = Number(await ton(BUT));
    await k.ok(ban(lines, '130000', { selected: [key], fingerprint: g.promo.fingerprint }));
    expect(t0 - Number(await ton(BUT))).toBe(2);
    await tat(p.id);
  });

  it('quà theo tổng đơn: mỗi ngưỡng một lần quà', async () => {
    const p = await ct('TONG', 'order_gift', [{ type: 'order_gift', gifts: [{ item_id: QUA, qty: 1 }, { item_id: BUT, qty: 2 }] }], { options: { min_order_total: '200000' } });
    const g = await gia([dong(AO, '5')]);
    expect(g.promo.rows.map((r: Row) => [r.gift_qty, r.choice_group !== null])).toEqual([['4', true], ['2', true]]);
    const hai = await gia([dong(AO, '5')], { selected: g.promo.rows.map((r: Row) => r.key) });
    expect(hai.promo.selected).toHaveLength(1); // chọn 1 trong 2
    await tat(p.id);
  });

  // [2026-12-28 07:09 PM Johnny Chu - Chu Hoàng Anh] L1-CHON-QUA — khách chọn 2 trong 3 quà
  it('khách chọn 2 trong 3 quà: chưa đủ thì chưa có quà, đủ thì cả hai trừ tồn; khai số chọn sai thì không lưu; chương trình không khai thì câu trả lời không thêm trường', async () => {
    const LY = await k.hang('ql', `LYC${k.RUN}`, KHO, '100'), gifts = [{ item_id: BUT, qty: 1 }, { item_id: LY, qty: 1 }, { item_id: QUA, qty: 1 }], luat = (choose?: number) => [{ type: 'buy_get', buy: [{ item_id: AO, qty: '1' }], gifts, ...(choose === undefined ? {} : { choose }) }];
    for (const n of [3, 0, 1.5]) expect((await luu({ code: 'CHONSAI', name: 'x', kind: 'buy_get', rules: luat(n) })).statusCode).toBeGreaterThanOrEqual(400);
    const cu = await ct('CHONCU', 'buy_get', luat()), g0 = await gia([dong(AO)]);
    expect(g0.promo.rows).toHaveLength(3);
    expect(g0.promo.rows.some((r: Row) => 'choose' in r)).toBe(false);
    expect(cu.rules[0]).not.toHaveProperty('choose');
    await tat(cu.id);
    const p = await ct('CHON2', 'buy_get', luat(2)), g = await gia([dong(AO)]), keyOf = (id: string) => g.promo.rows.find((r: Row) => r.item_id === id).key;
    expect(g.promo.rows.map((r: Row) => r.choose)).toEqual([2, 2, 2]);
    const mot = await gia([dong(AO)], { selected: [keyOf(BUT)] });
    expect([mot.promo.selected, mot.promo.gifts]).toEqual([[keyOf(BUT)], []]);
    const chon = [keyOf(BUT), keyOf(LY)], hai = await gia([dong(AO)], { selected: chon });
    expect(hai.promo.gifts.map((x: Row) => [x.key, x.qty]).sort()).toEqual(chon.map((x) => [x, '1']).sort());
    const t0 = [Number(await ton(BUT)), Number(await ton(LY))];
    await k.ok(ban([dong(AO)], '100000', { selected: chon, fingerprint: hai.promo.fingerprint }));
    expect([Number(await ton(BUT)), Number(await ton(LY))]).toEqual(t0.map((x) => x - 1));
    await tat(p.id);
  });
});

describe('L2-KM2 mã giảm giá', () => {
  const V = (o: object = {}) => [{ type: 'voucher', mode: 'amount', value: '20000', ...o }];
  it('nhập mã mới giảm; sai mã, chưa đủ đơn, sai chi nhánh báo riêng; chốt đơn với mã hỏng thì từ chối, không ghi đơn', async () => {
    const p = await ct('GIAM20', 'voucher', V({ min_order: '100000' }));
    expect((await gia([dong(AO)])).totals.total).toBe('100000');
    expect(await gia([dong(AO)], { coupons: ['GIAM20'] })).toMatchObject({ totals: { total: '80000' }, promo: { applied: [{ code: 'GIAM20', via_coupon: true }] } });
    expect((await gia([dong(BUT)], { coupons: ['GIAM20', 'KHONGCO'] })).promo.coupon_errors).toMatchObject([{ coupon: 'GIAM20', code: 'COUPON_NOT_ELIGIBLE' }, { coupon: 'KHONGCO', code: 'COUPON_UNKNOWN' }]);
    const n0 = (await pgq('SELECT count(*)::int AS n FROM kiot_sale WHERE tenant_id = $1', [A]))[0]!.n;
    expect(await loi(ban([dong(BUT)], '30000', { coupons: ['GIAM20'] }))).toEqual([409, 'PROMO_CHANGED']);
    expect((await pgq('SELECT count(*)::int AS n FROM kiot_sale WHERE tenant_id = $1', [A]))[0]!.n).toBe(n0);
    await tat(p.id);
    const c = await ct('CN2THOI', 'voucher', V(), { branches: ['CN2'] });
    expect((await gia([dong(AO)], { coupons: ['CN2THOI'] })).promo.coupon_errors[0].code).toBe('COUPON_WRONG_BRANCH');
    await tat(c.id);
  });

  it('mỗi khách một lượt (mặc định); khách khác vẫn dùng được; huỷ đơn thì trả lại lượt', async () => {
    const p = await ct('MOTLAN', 'voucher', V()), khach = { partner_name: 'Lan', partner_phone: '0977000001' }, promo = { coupons: ['MOTLAN'] };
    const s = await k.ok(ban([dong(AO)], '80000', promo, { ...khach, payments: [{ method: 'QR', amount: '80000' }], qr_wait: true }));
    expect((await gia([dong(AO)], promo, { partner_phone: '+84977000001' })).promo.coupon_errors[0].code).toBe('COUPON_CUSTOMER_USED');
    expect(await loi(ban([dong(AO)], '80000', promo, khach))).toEqual([409, 'PROMO_CHANGED']);
    await k.ok(ban([dong(AO)], '80000', promo, { ...khach, partner_phone: '0977000002' }));
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${s.sale_id}/huy`, {}));
    await k.ok(ban([dong(AO)], '80000', promo, khach));
    await tat(p.id);
  });

  it('lượt cuối: hai quầy chốt cùng lúc chỉ một đơn được giảm', async () => {
    for (let i = 0; i < 3; i++) {
      const p = await ct(`CUOI${i}`, 'voucher', V({ total_qty: 1 }));
      const rs = await Promise.all([1, 2, 3].map((n) => loi(ban([dong(AO)], '80000', { coupons: [`CUOI${i}`] }, { quay: n % 2 ? Q : Q2 }))));
      expect(rs.map((r) => r[0]).sort()).toEqual([201, 409, 409]);
      expect((await k.ok(k.goi('ql', 'GET', `/kiot/khuyen-mai?q=CUOI${i}`))).items[0].used_total).toBe(1);
      await tat(p.id);
    }
  });
});

describe('L2-KM2 chốt đơn tính lại', () => {
  it('chương trình vừa đổi hoặc tắt sau báo giá: từ chối, không bán theo số cũ; tiền giảm máy khách không tự khai được', async () => {
    const p = await ct('DOI', 'percent', [{ type: 'percent', item_id: AO, pct: '10' }]), g = await gia([dong(AO)]);
    const promo = { selected: g.promo.selected, fingerprint: g.promo.fingerprint };
    await k.ok(luu({ id: p.id, version: 1, code: 'DOI', name: 'CT DOI', kind: 'percent', rules: [{ type: 'percent', item_id: AO, pct: '5' }] }));
    expect(await loi(ban([dong(AO)], '90000', promo))).toEqual([409, 'PROMO_CHANGED']);
    expect(await loi(ban([dong(AO)], '90000', { selected: g.promo.selected }))).toEqual([400, 'PAYMENT_MISMATCH']);
    expect((await k.ok(ban([dong(AO)], '100000', {}))).promotions).toEqual([]); // chốt đơn không tự chọn thêm chương trình
    await tat(p.id);
    expect(await loi(ban([dong(AO)], '90000', promo))).toEqual([409, 'PROMO_CHANGED']);
  });

  it('hai chương trình cùng mã không cộng dồn thì chỉ áp một; cho cộng dồn thì áp cả hai, đơn ghi đủ hai khoản', async () => {
    const r = (pct: string) => [{ type: 'percent', item_id: AO, pct }];
    const a = await ct('S1', 'percent', r('10')), b = await ct('S2', 'percent', r('20'));
    const g = await gia([dong(AO)]);
    expect([g.totals.total, g.promo.rows.map((x: Row) => [x.code, x.selected, x.blocked])]).toEqual(['80000', expect.arrayContaining([['S2', true, ''], ['S1', false, 'conflict']])]);
    expect(await loi(ban([dong(AO)], '70000', { selected: g.promo.rows.map((x: Row) => x.key) }))).toEqual([409, 'PROMO_CHANGED']);
    for (const [p, pct] of [[a, '10'], [b, '20']] as const) await k.ok(luu({ id: p.id, version: 1, code: p.code, name: p.name, kind: 'percent', rules: r(pct), allow_stack: true }));
    const s = await k.ok(ban([dong(AO)], '70000', { selected: g.promo.rows.map((x: Row) => x.key) }));
    expect(s.promotions.map((x: Row) => x.discount).sort()).toEqual(['10000', '20000']);
    await tat(a.id); await tat(b.id);
  });
});

describe('L2-KM2 đổi hàng', () => {
  it('đơn mới của phiếu đổi cũng được tính khuyến mại; đơn sai khuyến mại thì phiếu trả cũng không ghi', async () => {
    const cu = await k.ok(ban([dong(AO)], '100000', {}));
    const p = await ct('DOIHANG', 'percent', [{ type: 'percent', item_id: BUT, pct: '10' }]);
    const doi = (order: object) => k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q, return: { sale_no: cu.sale_no, reason: 'Đổi loại', lines: [{ line_key: '1', qty: '1' }] }, order: { lines: [dong(BUT, '5')], ...order } });
    expect(await loi(doi({ payments: [{ method: 'TM', amount: '35000' }], promo: { coupons: ['KHONGCO'] } }))).toEqual([409, 'PROMO_CHANGED']);
    const r = await k.ok(doi({ payments: [{ method: 'TM', amount: '35000' }], promo: { selected: [`discount:${p.id}:BUT${k.RUN}`] } }));
    expect([r.sale.totals.total, r.sale.offset, r.sale.promotions[0].discount]).toEqual(['135000', '100000', '15000']);
  });
});
