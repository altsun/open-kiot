// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:21 PM Johnny Chu - Chu Hoàng Anh] L2-DOI-DIEM — đổi điểm lấy quà, đổi điểm lấy voucher rồi dùng voucher, qua API thật trên PostgreSQL thử.
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_170_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', AO = '', QUA = '', VER = 0;
type Row = Record<string, any>;
const BA = '0978000001', NAM = '0978000002', TU = '0978000003';
const dong = (qty: string) => [{ line_key: '1', item_id: AO, qty }];
const than = (qty: string, phone?: string, them: Row = {}): Row => ({ quay: Q, lines: dong(qty), ...(phone ? { partner_phone: phone, partner_name: `Khách ${phone}` } : {}), ...them });
const banThu = (qty: string, tien: string, phone?: string, them: Row = {}) => k.goi('ql', 'POST', '/kiot/ban-hang', { payments: [{ method: 'TM', amount: tien }], ...than(qty, phone, them) });
const ban = (qty: string, tien: string, phone?: string, them: Row = {}): Promise<Row> => k.ok(banThu(qty, tien, phone, them));
const gia = (qty: string, phone?: string, them: Row = {}): Promise<Row> => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines: dong(qty), ...(phone ? { partner_phone: phone } : {}), ...them }));
const diem = (code: string): Promise<Row> => k.ok(k.goi('tn', 'GET', `/kiot/khach/${code}/diem`));
const don = (s: Row): Promise<Row> => k.ok(k.goi('ql', 'GET', `/kiot/ban-hang/${s.sale_id}`));
const ma = (code: string): Row => ({ promo: { coupons: [code] } });
const tuChoi = async (r: ReturnType<typeof banThu>) => { const x = await r; return [x.statusCode, JSON.parse(x.body).error.details?.code ?? x.body]; };
const chuongTrinh = (): Row => ({
  settings: { earn: true, redeem: true }, tiers: [{ key: 'moi', name: 'Mới', min_points: 0 }, { key: 'vang', name: 'Vàng', min_points: 900 }],
  policies: [{ code: 'TIEN', title: 'Tích', kind: 'amount', active: true }, { code: 'DOI', title: 'Đổi quà', kind: 'gift', active: true, rewards: [{ code: 'COC', name: 'Cốc', points: 100, item_id: QUA, qty: 2 }, { code: 'VIP', name: 'Quà Vàng', points: 10, min_tier: 'vang', item_id: QUA }] },
    { code: 'PV', title: 'Đổi voucher', kind: 'voucher', active: true, rewards: [{ code: 'V20', name: 'Giảm 20%', points: 200, qty: 2, discount_type: 'percent', discount_value: '20', max_discount: '30000', min_order: '100000', use_days: 30 }] }],
});
const luu = async (o: Row) => { VER = (await k.ok(k.goi('ql', 'POST', '/kiot/diem/chuong-trinh', { ...o, base_version: VER }))).version; };

beforeAll(async () => {
  k = await khung('kiotdoi', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  Q = `DD${k.RUN}`;
  await k.quay(A, Q, `KX${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `KX${k.RUN}`, '1000');
  QUA = await k.hang('ql', `QU${k.RUN}`, `KX${k.RUN}`, '7');
});
afterAll(() => k?.dong());

describe('L2-DOI-DIEM đổi điểm', () => {
  it('phần thưởng khai sai bị báo đúng chỗ; bản chương trình lưu trước khi có đổi điểm vẫn đọc được', async () => {
    const p = chuongTrinh(), sai = { ...p, policies: [{ ...p.policies[1], rewards: [{ code: 'A', name: 'A', points: 0 }, { code: 'a', name: 'B', points: 1, item_id: QUA }] }, { ...p.policies[2], rewards: [{ code: 'P', name: 'P', points: 1, discount_type: 'percent', discount_value: '101', qty: 21 }] }, { code: 'R', title: 'R', kind: 'gift' }] };
    const r = await k.goi('ql', 'POST', '/kiot/diem/chuong-trinh', { ...sai, base_version: 0 });
    expect(r.statusCode).toBe(400);
    for (const f of ['policies.0.rewards.0.points', 'policies.0.rewards.0.item_id', 'policies.0.rewards.1.code', 'policies.1.rewards.0.discount_value', 'policies.1.rewards.0.qty', 'policies.2.rewards']) expect(r.body).toContain(f);
    await pgq(`INSERT INTO kiot_point_program (tenant_id, version, content, created_by) VALUES ($1, 1, '{"settings":{"earn":true,"tier_multiplier":false,"label":"xu"},"tiers":[],"policies":[]}', 'cu')`, [A]);
    expect((await k.ok(k.goi('tn', 'GET', '/kiot/diem/chuong-trinh'))).content.settings).toEqual({ earn: true, tier_multiplier: false, redeem: false, min_redeem: 0, label: 'xu' });
    VER = 1;
    expect(await gia('1', BA)).toMatchObject({ redeem: null });
    await luu(p);
  });

  it('đổi quà: báo giá thêm dòng quà 0đ, tổng tiền không đổi; chốt đơn trừ điểm và trừ tồn quà; quà không trả lại được', async () => {
    expect(await ban('5', '500000', BA)).toMatchObject({ points_earned: '500', loyalty: { points_redeemed: '0', rewards: [], vouchers_used: [], vouchers_issued: [] } });
    const g = await gia('1', BA, { redeem: ['DOI.COC', 'DOI.COC'] });
    expect(g.redeem).toMatchObject({ available: '500', points: 200, left: '300', problems: [], gifts: [{ key: 'DOI.COC', line_key: 'lp-1' }, { key: 'DOI.COC', line_key: 'lp-2' }], choices: [{ key: 'DOI.COC', points: 100, can_redeem: true, qty: 2 }, { key: 'PV.V20', kind: 'voucher' }] });
    expect([g.totals.total, g.lines.map((l: Row) => [l.line_key, l.qty, l.gross, l.is_gift])]).toEqual(['100000', [['1', '1', '100000', false], ['lp-1', '2', '0', true], ['lp-2', '2', '0', true]]]);
    const s = await ban('1', '100000', BA, { redeem: ['DOI.COC', 'DOI.COC'] });
    expect([s.points_earned, s.loyalty.points_redeemed, s.loyalty.rewards.map((r: Row) => r.line_key)]).toEqual(['100', '200', ['lp-1', 'lp-2']]);
    expect((await don(s)).loyalty).toEqual(s.loyalty);
    expect(await diem(BA)).toMatchObject({ balance: '400', available: '400', total_earned: '600' });
    const cb = (await k.ok(k.goi('ql', 'GET', `/kiot/tra-hang/chuan-bi?sale_no=${s.sale_no}`))).lines;
    expect(cb.map((l: Row) => [l.line_key, l.returnable_qty, l.point_gift])).toEqual([['1', '1', false], ['lp-1', '0', true], ['lp-2', '0', true]]);
    const tra = (lines: Row[]) => k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, reason: 'lỗi', refund_method: 'TM', lines });
    expect((await tra([{ line_key: 'lp-1', qty: '1' }])).body).toContain('RETURN_QTY');
    expect(await k.ok(tra([{ line_key: '1', qty: '1' }]))).toMatchObject({ total: '100000', sale_status: 'returned' });
    expect((await diem(BA)).balance).toBe('300');
  });

  it('không đủ điểm, chưa đủ hạng, chưa chọn khách, quà hết hàng: báo giá nói lý do, chốt đơn bị từ chối, không trừ gì', async () => {
    expect((await gia('1', BA, { redeem: ['DOI.COC', 'DOI.COC', 'DOI.COC', 'DOI.COC'] })).redeem).toMatchObject({ gifts: [], problems: [{ code: 'POINTS_SHORT' }] });
    expect(await tuChoi(banThu('1', '100000', BA, { redeem: Array(4).fill('DOI.COC') }))).toEqual([409, 'POINTS_SHORT']);
    expect(await tuChoi(banThu('1', '100000', BA, { redeem: ['DOI.VIP'] }))).toEqual([409, 'REWARD_TIER']);
    expect(await tuChoi(banThu('1', '100000', undefined, { redeem: ['DOI.COC'] }))).toEqual([409, 'REDEEM_NEED_CUSTOMER']);
    expect(await tuChoi(banThu('1', '100000', BA, { redeem: ['DOI.COC', 'DOI.COC'] }))).toEqual([409, 'STOCK_INSUFFICIENT']);
    expect((await diem(BA)).balance).toBe('300');
  });

  it('hai quầy đổi cùng lúc: điểm chỉ đủ một lần thì một đơn được, đơn kia bị từ chối', async () => {
    await ban('2', '200000', TU);
    const r = await Promise.all([1, 2].map(() => banThu('1', '100000', TU, { redeem: ['PV.V20'] })));
    expect(r.map((x) => x.statusCode).sort()).toEqual([201, 409]);
    expect((await diem(TU)).history.filter((h: Row) => h.kind === 'redeem')).toHaveLength(1);
  });

  it('việc khác đang trừ điểm của khách thì đơn đổi điểm chờ, rồi tính lại trên số điểm còn thật', async () => {
    await ban('1', '100000', TU);
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL }), t = [A, TU];
    await c.connect();
    try {
      await c.query('BEGIN');
      await c.query('SELECT 1 FROM kiot_point_account WHERE tenant_id = $1 AND partner_code = $2 FOR UPDATE', t);
      const cho = banThu('1', '100000', TU, { redeem: ['PV.V20'] }).then((x) => x);
      await new Promise((ok) => setTimeout(ok, 700));
      const id = (await c.query("INSERT INTO kiot_point_entry (tenant_id, partner_code, kind, points, ref_key, created_by) VALUES ($1, $2, 'redeem', -50, 'redeem:thu', 'thu') RETURNING id", t)).rows[0].id;
      await c.query("INSERT INTO kiot_point_take (tenant_id, entry_id, lot_id, points) SELECT $1, $3, max(id), 50 FROM kiot_point_entry WHERE tenant_id = $1 AND partner_code = $2 AND kind = 'earn'", [...t, id]);
      await c.query('COMMIT');
      expect(await tuChoi(cho as never)).toEqual([409, 'POINTS_SHORT']);
    } finally { await c.end(); }
  });
});

describe('L2-DOI-DIEM voucher đổi điểm', () => {
  it('đổi voucher rồi dùng: giảm chia vào dòng sau giảm tay, kẹp mức tối đa, mỗi mã một lần, đúng chủ, đủ đơn tối thiểu', async () => {
    const s = await ban('1', '100000', BA, { redeem: ['PV.V20'] }), [v1, v2] = s.loyalty.vouchers_issued;
    expect([s.loyalty.points_redeemed, s.loyalty.vouchers_issued.length, v1]).toEqual(['200', 2, expect.objectContaining({ name: 'Giảm 20%', discount_type: 'percent', discount_value: '20', max_discount: '30000', min_order: '100000' })]);
    expect(v1.code).toMatch(/^PV-[0-9A-F]{10}$/);
    expect(v2.code).not.toBe(v1.code);
    expect((await diem(BA)).vouchers.map((v: Row) => v.code)).toEqual([v1.code, v2.code]);
    const g = await gia('1', BA, ma(v1.code.toLowerCase()));
    expect([g.totals.total, g.lines[0].discount_gross, g.redeem.voucher, g.promo.coupon_errors]).toEqual(['80000', '20000', { code: v1.code, name: 'Giảm 20%', amount: '20000' }, []]);
    for (const [phone, qty, code] of [[NAM, '1', 'VOUCHER_NOT_OWNER'], [undefined, '1', 'VOUCHER_NOT_OWNER']] as const) {
      const x = await gia(qty, phone, ma(v1.code));
      expect([x.totals.total, x.promo.coupon_errors[0].code]).toEqual(['100000', code]);
      expect(await tuChoi(banThu(qty, '100000', phone, ma(v1.code)))).toEqual([409, code]);
    }
    const giam = { quay: Q, partner_phone: BA, ...ma(v1.code), lines: [{ line_key: '1', item_id: AO, qty: '1', discount_gross: '1000', manual_reason: 'giảm' }] };
    expect((await k.ok(k.goi('ql', 'POST', '/kiot/ban-hang/bao-gia', giam))).promo.coupon_errors[0].code).toBe('VOUCHER_MIN_ORDER');
    expect((await gia('3', BA, { promo: { coupons: [v1.code, v2.code] } })).promo.coupon_errors[0]).toMatchObject({ coupon: v2.code, code: 'VOUCHER_ONE_PER_ORDER' });
    const d = await ban('3', '270000', BA, ma(v1.code));
    expect([d.points_earned, d.loyalty.vouchers_used, (await don(d)).loyalty.vouchers_used]).toEqual(['270', [{ code: v1.code, name: 'Giảm 20%', amount: '30000' }], d.loyalty.vouchers_used]);
    expect(await tuChoi(banThu('1', '80000', BA, ma(v1.code)))).toEqual([409, 'VOUCHER_USED']);
    expect((await diem(BA)).vouchers.map((v: Row) => v.code)).toEqual([v2.code]);
  });

  it('đơn chờ tiền QR: trừ điểm ngay, phát voucher khi tiền về; huỷ thì trả điểm đúng hạn cũ và trả voucher', async () => {
    await ban('5', '500000', NAM);
    await pgq("UPDATE kiot_point_entry SET expires_at = now() + interval '40 days' WHERE tenant_id = $1 AND partner_code = $2", [A, NAM], true);
    const cho = (tien: string, them: Row) => ban('1', tien, NAM, { payments: [{ method: 'QR', amount: tien }], qr_wait: true, ...them });
    const a = await cho('100000', { redeem: ['PV.V20'] });
    expect([a.loyalty.points_redeemed, a.loyalty.vouchers_issued, (await diem(NAM)).balance]).toEqual(['200', [], '300']);
    const xong = await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${a.sale_id}/qr/xac-nhan`, { amount: '100000' }));
    const [v] = xong.loyalty.vouchers_issued;
    expect(xong.loyalty.vouchers_issued).toHaveLength(2);
    const b = await cho('80000', { redeem: ['PV.V20'], ...ma(v.code) });
    expect([(await diem(NAM)).balance, (await diem(NAM)).vouchers.length]).toEqual(['200', 1]);
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${b.sale_id}/huy`, {}));
    const d = await diem(NAM);
    expect([d.balance, d.available, d.total_earned, d.vouchers.length, d.history[0].kind, d.history[0].expires_at === null]).toEqual(['400', '400', '600', 2, 'adjust', false]);
    expect((await ban('1', '80000', NAM, ma(v.code))).loyalty.vouchers_used).toHaveLength(1);
  });
});
