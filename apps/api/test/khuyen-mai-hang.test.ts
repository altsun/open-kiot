// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:43 AM Johnny Chu - Chu Hoàng Anh] L3-VIP-HANG — ưu đãi theo hạng thành viên qua API thật: hạng lấy từ sổ điểm, nhập mã mới áp, đơn ghi đúng khoản giảm.
// [2026-12-30 05:48 PM Johnny Chu - Chu Hoàng Anh] KIEM-MAT-MANG — báo giá trả thêm bản chương trình đang dùng (version, hash).
import { afterAll, beforeAll, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_910_000 + (Date.now() % 9000);
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, Q = '', AO = '', P = {} as Row;
const LAN = '0977100001', MAI = '0977100002';
const luu = (o: Row, ten: 'ql' | 'tn' = 'ql') => k.goi(ten, 'POST', '/kiot/khuyen-mai', { active: true, allow_stack: false, name: 'Khách quen', kind: 'member_tier', ...o });
const don = (phone?: string, promo: Row = { coupons: ['VIP'] }): Row => ({ quay: Q, lines: [{ line_key: '1', item_id: AO, qty: '3' }], promo, ...(phone ? { partner_phone: phone } : {}) });
const gia = (phone?: string, promo?: Row): Promise<Row> => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang/bao-gia', don(phone, promo)));
const ban = (tong: string, phone?: string, promo?: Row) => k.goi('tn', 'POST', '/kiot/ban-hang', { ...don(phone, promo), ...(phone ? { partner_name: `Khách ${phone}` } : {}), payments: [{ method: 'TM', amount: tong }] });

beforeAll(async () => {
  k = await khung('kiotvip', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  Q = `VI${k.RUN}`;
  await k.quay(A, Q, `KV${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `KV${k.RUN}`, '1000');
  await k.ok(k.goi('ql', 'POST', '/kiot/diem/chuong-trinh', { settings: { earn: true }, tiers: [{ key: 'moi', name: 'Mới', min_points: 0 }, { key: 'vang', name: 'Vàng', min_points: 300 }], policies: [{ code: 'TIEN', title: 'Tích theo tiền', kind: 'amount', active: true }], base_version: 0 }));
  P = await k.ok(luu({ code: 'VIP', rules: [{ type: 'member_tier', tier: 'vang', pct: '10', max_discount: '25000' }, { type: 'member_tier', tier: 'moi', points_multiplier: '2' }] }));
});
afterAll(() => k?.dong());

it('khách mới nhập mã: không giảm, báo số điểm của chương trình; mua đủ lên hạng thì được giảm có trần, đơn ghi khoản giảm', async () => {
  const g = await gia(LAN);
  expect([g.totals.total, g.promo.applied]).toEqual(['300000', [{ program_id: P.id, code: 'VIP', name: 'Khách quen', via_coupon: true, discount: '0', points: 600, version: 1, hash: expect.any(String) }]]);
  const s = await k.ok(ban('300000', LAN)) as Row;
  expect([s.points_earned, s.promotions]).toEqual(['300', []]); // sổ điểm chỉ tích theo chương trình điểm
  const v = await gia(LAN);
  expect([v.totals.total, v.promo.applied[0].discount, v.promo.applied[0].points]).toEqual(['275000', '25000', undefined]);
  const d = await k.ok(ban('275000', LAN, { coupons: ['VIP'], fingerprint: v.promo.fingerprint })) as Row;
  expect((await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${d.sale_id}`)) as Row).promotions).toEqual([{ line_key: '1', program_id: P.id, code: 'VIP', name: 'Khách quen', via_coupon: true, discount: '25000', gift: false }]);
});

it('khách lẻ nhập mã thì báo chưa đủ điều kiện; không nhập mã thì không áp; máy khách không tự khai hạng để được giảm', async () => {
  const le = await gia();
  expect([le.totals.total, le.promo.coupon_errors[0].code]).toEqual(['300000', 'COUPON_NOT_ELIGIBLE']);
  expect((await gia(LAN, {})).totals.total).toBe('300000');
  const gian = await ban('275000', MAI);
  expect([gian.statusCode, gian.json().error?.details?.code]).toEqual([400, 'PAYMENT_MISMATCH']);
});

it('chương trình giảm giá thường khai điều kiện hạng: chỉ tự áp cho khách hạng đó', async () => {
  const p = await k.ok(luu({ code: 'AO5', kind: 'percent', rules: [{ type: 'percent', item_id: AO, pct: '5' }], options: { member_tiers: ['vang'] } })) as Row;
  expect([(await gia(LAN, {})).totals.total, (await gia(MAI, {})).totals.total, (await gia(undefined, {})).totals.total]).toEqual(['285000', '300000', '300000']);
  await k.ok(k.goi('ql', 'POST', `/kiot/khuyen-mai/${p.id}/luu-tru`, {}));
});

it('khai sai thì không lưu: hạng lặp lại, lẫn luật loại khác, quá 100%; bảng cũng chỉ nhận loại đã biết', async () => {
  const m = (r: Row) => ({ type: 'member_tier', tier: 'vang', ...r });
  const sai = await Promise.all([[m({ pct: '5' }), m({ pct: '6' })], [m({}), { type: 'percent', item_id: AO, pct: '5' }], [m({ pct: '101' })]].map((rules) => luu({ code: 'SAI', rules })));
  expect([sai.map((x) => x.statusCode), (await luu({ code: 'SAI', rules: [m({})] }, 'tn')).statusCode]).toEqual([[400, 400, 400], 403]);
  await expect(pgq("UPDATE kiot_khuyen_mai SET kind = 'la' WHERE tenant_id = $1", [A])).rejects.toThrow(/kind_check/);
});
