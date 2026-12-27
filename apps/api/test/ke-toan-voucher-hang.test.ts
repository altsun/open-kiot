// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 06:26 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER — voucher hãng đi từ đơn bán thật tới chứng từ gửi Kế toán: mỗi khoản mang đúng mã hình thức khai ở đợt phát của nó. PostgreSQL và HTTP thật, đầu Kế toán GIẢ LẬP.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, pump, q, skipWait } from './gia-lap/cua-hang.js';
import { day, khung } from './quy-khung.js';

const ID = 1_890_000 + (Date.now() % 9000), T = String(ID), KH = '0968100001';
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, fake: FakeKetoan, Q = '', AO = '', n = 0;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
const ban = (payments: Row[], vouchers: string[]) => k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: AO, qty: '3' }], partner_name: 'Khách thử', partner_phone: KH, payments, vouchers });
const sync = async () => { await pump(T); await skipWait(T); await deliver(T); };
const gui = async (ref: string) => (await deliveries(T)).filter((d) => d.doc_ref === ref).at(-1)!;
const khoan = (d: Row) => d.payload.payments.map((p: Row) => [p.methodCode, p.amount, p.reference ?? '']);
async function maHang(payment_method: string, discount_value: string): Promise<string> {
  const c = await k.ok(k.goi('ql', 'POST', '/kiot/voucher/dot', { code: `H${++n}`, name: `Hãng ${n}`, kind: 'cash', issuer: 'brand', brand_partner: 'NCC-THU', payment_method, discount_type: 'amount', discount_value, valid_from: day(0) }));
  return (await k.ok(k.goi('ql', 'POST', `/kiot/voucher/dot/${c.id}/ma`, { mode: 'generate', phones: [KH], per_phone: 1 }))).created[0].code;
}

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  k = await khung('kiotkvh', { ql: { tenant: ID, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua', 'kiot:ke-toan-xem', 'kiot:ke-toan-gui'] } });
  Q = `HV${k.RUN}`;
  await k.quay(ID, Q, `V${k.RUN}`, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, `V${k.RUN}`, '100');
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  await connect(T, fake.url, 'kt_voucher_hang_00000000000000');
});
afterAll(async () => { await k?.dong(); await fake?.stop(); });

it('hai voucher hãng khai hai mã khác nhau, một dòng VOUCHER thu ngân nhập và tiền mặt: chứng từ gửi đi có đúng bốn khoản, đúng mã; sửa hình thức tiền mặt rồi gửi lại vẫn đúng', async () => {
  const a = await maHang('VC-HANG-A', '70000'), b = await maHang('VC-HANG-B', '40000');
  const s: Row = await k.ok(ban([{ method: 'TM', amount: '160000' }, { method: 'VOUCHER', amount: '30000', reference: 'GIAY-01' }], [a, b]));
  await sync();
  const hang = [['VOUCHER', 30000, 'GIAY-01'], ['VC-HANG-A', 70000, a], ['VC-HANG-B', 40000, b]], d = await gui(s.sale_id);
  expect([d.status, khoan(d)]).toEqual(['posted', [['TM', 160000, ''], ...hang]]);
  expect(fake.money.received([s.sale_id])).toEqual({ TM: 160000, VOUCHER: 30000, 'VC-HANG-A': 70000, 'VC-HANG-B': 40000 });
  const [v] = await q<{ p: Row[] }>("SELECT snapshot->'payments' AS p FROM document_versions WHERE tenant_id = $1 AND doc_ref = $2 ORDER BY version DESC LIMIT 1", [T, s.sale_id]);
  expect(v!.p.map((p) => p.ledger_method ?? '')).toEqual(['', '', 'VC-HANG-A', 'VC-HANG-B']);
  const [tm] = await q<{ c: string }>("SELECT p.collection_id AS c FROM kiot_sale_payment p JOIN kiot_sale s ON s.id = p.sale_id WHERE s.doc_ref = $1 AND p.method_code = 'TM'", [s.sale_id]);
  await k.ok(k.goi('ql', 'POST', '/kiot/khoan-thu/hinh-thuc', { origin_id: tm!.c, lines: [{ method: 'CK', amount: '160000' }] }));
  await sync(); await sync();
  expect(khoan(await gui(s.sale_id))).toEqual([['CK', 160000, ''], ...hang]);
});

it('gõ lại mã voucher hãng thành dòng thanh toán VOUCHER thì không chốt được đơn', async () => {
  const c = await maHang('VC-HANG-C', '10000'), r = await ban([{ method: 'TM', amount: '280000' }, { method: 'VOUCHER', amount: '10000', reference: c.toLowerCase() }], [c]);
  expect([r.statusCode, r.json().error.details.code]).toEqual([400, 'PAYMENT_VOUCHER']);
});
