// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 06:50 PM Johnny Chu - Chu Hoàng Anh] L3-DON-DU-BO — một đơn có đủ khách, khuyến mại tặng quà, đổi điểm, voucher cửa hàng, voucher hãng, ghi chú: đơn giữ đủ và chứng từ gửi Kế toán khớp từng dòng, từng khoản. PostgreSQL và HTTP thật, đầu Kế toán GIẢ LẬP.
//   Đơn ở OpenPOS: open-pos@104b3075:react/src/features/checkout/checkout.ts:127-175. Phần nào của đơn vào chứng từ: open-ketoan@e387cf7f4:modules/pos/api/domain/order.ts:560-600 (ghi chú và điểm nằm ở đơn, dòng 679-680, không vào chứng từ).
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, pump, skipWait } from './gia-lap/cua-hang.js';
import { day, khung } from './quy-khung.js';

const ID = 1_910_000 + (Date.now() % 9000), T = String(ID), KH = '0968200001', TEN = 'Khách đủ bộ';
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, fake: FakeKetoan, Q = '', AO = '', QUA = '', COC = '', n = 0;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
const khach = { partner_name: TEN, partner_phone: KH };
const ql = (path: string, body: object): Promise<Row> => k.ok(k.goi('ql', 'POST', path, body));
const sync = async () => { await pump(T); await skipWait(T); await deliver(T); };
const maVoucher = async (o: Row): Promise<string> => {
  const c = await ql('/kiot/voucher/dot', { code: `B${++n}`, name: `Đợt ${n}`, kind: 'cash', discount_type: 'amount', valid_from: day(0), ...o });
  return (await ql(`/kiot/voucher/dot/${c.id}/ma`, { mode: 'generate', phones: [KH], per_phone: 1 })).created[0].code;
};

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  k = await khung('kiotkdb', { ql: { tenant: ID, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua', 'kiot:ke-toan-xem', 'kiot:ke-toan-gui'] } });
  Q = `DB${k.RUN}`;
  await k.quay(ID, Q, `D${k.RUN}`, 'CN1');
  [AO, QUA, COC] = [await k.hang('ql', `AO${k.RUN}`, `D${k.RUN}`, '100'), await k.hang('ql', `QT${k.RUN}`, `D${k.RUN}`, '100'), await k.hang('ql', `CO${k.RUN}`, `D${k.RUN}`, '100')];
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  await connect(T, fake.url, 'kt_don_du_bo_0000000000000000');
});
afterAll(async () => { await k?.dong(); await fake?.stop(); });

it('đơn đủ khách, khuyến mại, quà, điểm, voucher, ghi chú: chứng từ mang đúng khách, từng dòng, từng khoản, tổng, phiên bản; đơn giữ ghi chú và điểm; giao lại không thêm bản', async () => {
  await ql('/kiot/diem/chuong-trinh', { base_version: 0, settings: { earn: true, redeem: true }, tiers: [{ key: 'moi', name: 'Mới', min_points: 0 }],
    policies: [{ code: 'TIEN', title: 'Tích', kind: 'amount', active: true }, { code: 'DOI', title: 'Đổi quà', kind: 'gift', active: true, rewards: [{ code: 'COC', name: 'Cốc', points: 100, item_id: COC, qty: 1 }] }] });
  await ql('/kiot/ban-hang', { quay: Q, ...khach, lines: [{ line_key: '1', item_id: AO, qty: '2' }], payments: [{ method: 'TM', amount: '200000' }] }); // có điểm để đổi
  await ql('/kiot/khuyen-mai', { code: 'TANG', name: 'Mua áo tặng quà', kind: 'buy_get', active: true, allow_stack: false, rules: [{ type: 'buy_get', buy: [{ item_id: AO, qty: '3' }], gifts: [{ item_id: QUA, qty: 1 }] }] });
  const shop = await maVoucher({ issuer: 'shop', discount_value: '50000' }), hang = await maVoucher({ issuer: 'brand', brand_partner: 'NCC-THU', payment_method: 'VC-HANG', discount_value: '40000' });
  const than = { quay: Q, ...khach, lines: [{ line_key: '1', item_id: AO, qty: '3' }], redeem: ['DOI.COC'], vouchers: [shop, hang] };
  const g = await ql('/kiot/ban-hang/bao-gia', { ...than, promo: {} });
  const s = await ql('/kiot/ban-hang', { ...than, note: 'Giao sau 5 giờ', promo: { selected: [g.promo.rows[0].key] }, expected_total: '250000', payments: [{ method: 'TM', amount: '150000' }, { method: 'CK', amount: '60000', reference: 'GD-01' }] });
  await sync();
  const d = (await deliveries(T)).filter((x) => x.doc_ref === s.sale_id), doc = d[0]!.payload as Row;
  expect([d.length, d[0]!.status, d[0]!.version]).toEqual([1, 'posted', 1]);
  expect(doc).toMatchObject({ docType: 'sale', docKey: s.sale_id, docNo: s.sale_no, version: 1, branchCode: 'CN1', docDate: day(0), partner: { code: KH, name: TEN, phone: KH }, sourceRef: { version: 1 }, totals: { total: 250000 } });
  expect(doc.lines.map((l: Row) => [l.sku, l.qty, l.amountBeforeTax + l.taxAmount, l.isGift === true])).toEqual([[`AO${k.RUN}`, 3, 250000, false], [`QT${k.RUN}`, 1, 0, true], [`CO${k.RUN}`, 1, 0, true]]);
  expect(doc.payments.map((p: Row) => [p.methodCode, p.amount, p.reference ?? ''])).toEqual([['TM', 150000, ''], ['CK', 60000, 'GD-01'], ['VC-HANG', 40000, hang]]);
  expect(fake.money.received([s.sale_id])).toEqual({ TM: 150000, CK: 60000, 'VC-HANG': 40000 });
  const don: Row = await k.ok(k.goi('ql', 'GET', `/kiot/ban-hang/${s.sale_id}`));
  expect([don.note, don.loyalty.points_redeemed, don.loyalty.rewards.length, don.vouchers.used.map((v: Row) => [v.code, v.issuer, v.amount])]).toEqual(['Giao sau 5 giờ', '100', 1, [[shop, 'shop', '50000'], [hang, 'brand', '40000']]]);
  expect([doc.description, JSON.stringify(doc).includes('Giao sau')]).toEqual(['Bán hàng tại quầy', false]); // như module pos: ghi chú ở đơn, không vào chứng từ
  await k.ok(k.goi('ql', 'PUT', `/kiot/ban-hang/${s.sale_id}/ghi-chu`, { note: 'Đổi giờ giao' })); // sửa ghi chú không làm chứng từ đổi nội dung
  await sync();
  expect((await deliveries(T)).filter((x) => x.doc_ref === s.sale_id).map((x) => [x.version, x.status, JSON.stringify(x.payload)])).toEqual([[1, 'posted', JSON.stringify(doc)]]);
});
