// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:37 AM Johnny Chu - Chu Hoàng Anh] L3-VOUCHER-GIAY — thu bằng voucher giấy qua API thật: khai loại, quầy hỏi loại, bán, xem lại, chứng từ gửi Kế toán (đầu Kế toán GIẢ LẬP).
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, pump, q, skipWait } from './gia-lap/cua-hang.js';
import { khung } from './quy-khung.js';

const ID = 1_900_000 + (Date.now() % 9000), T = String(ID);
type Row = Record<string, any>;
let k: Awaited<ReturnType<typeof khung>>, fake: FakeKetoan, Q1 = '', Q2 = '', AO = '';
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
const loai = (o: Row, ten: 'ql' | 'tn' = 'ql') => k.goi(ten, 'POST', '/kiot/voucher-giay', o);
const nhan = async (quay: string) => (await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/voucher-giay?quay=${quay}`)) as Row).items;
const giay = (voucher_type: string, amount: string, voucher_count: number, them: Row = {}): Row => ({ method: 'VOUCHER', amount, voucher_type, voucher_count, ...them });
const ban = (payments: Row[], quay = Q1, qty = '1') => k.goi('tn', 'POST', '/kiot/ban-hang', { quay, lines: [{ line_key: '1', item_id: AO, qty }], payments });
const loi = async (r: ReturnType<typeof ban>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code ?? 'được']; };
const soDon = async () => (await q<{ n: string }>('SELECT count(*)::text AS n FROM kiot_sale WHERE tenant_id = $1', [T]))[0]!.n;

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  k = await khung('kiotvgi', { ql: { tenant: ID, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-xem', 'kiot:cau-hinh-sua', 'kiot:ke-toan-xem', 'kiot:ke-toan-gui'] }, tn: { tenant: ID, role: 'kiot_thu_ngan' } });
  Q1 = `GA${k.RUN}`; Q2 = `GB${k.RUN}`;
  await k.quay(ID, Q1, `V${k.RUN}`, 'CN1'); await k.quay(ID, Q2, `V${k.RUN}`, 'CN2');
  AO = await k.hang('ql', `AO${k.RUN}`, `V${k.RUN}`, '100');
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  await connect(T, fake.url, 'kt_voucher_giay_00000000000000');
  await k.ok(loai({ ma: '20k', ten: 'Voucher 20K', menh_gia: '20000', hinh_thuc_kt: 'PMH-20K' }));
  await k.ok(loai({ ma: '37K', ten: 'Voucher 37K', menh_gia: '37000', chi_nhanh: 'CN1' }));
  await k.ok(loai({ ma: 'CU', ten: 'Voucher cũ', menh_gia: '50000', dang_dung: false }));
});
afterAll(async () => { await k?.dong(); await fake?.stop(); });

it('quầy chỉ thấy loại đang nhận ở chi nhánh mình, mệnh giá nhỏ trước; thu ngân không khai được loại', async () => {
  const v20 = { code: '20K', name: 'Voucher 20K', denomination: '20000' };
  expect([await nhan(Q1), await nhan(Q2)]).toEqual([[v20, { code: '37K', name: 'Voucher 37K', denomination: '37000' }], [v20]]);
  expect((await loai({ ma: 'X', ten: 'X', menh_gia: '1000' }, 'tn')).statusCode).toBe(403);
});

it('hai loại voucher giấy và tiền mặt trong một đơn: xem lại thấy số tờ; Kế toán nhận đúng mã hình thức từng loại, loại chưa khai thì VOUCHER', async () => {
  const s = await k.ok(ban([giay('20K', '40000', 2), giay('37K', '37000', 1), { method: 'TM', amount: '23000', tendered: '50000' }])) as Row;
  const to = [{ name: 'Voucher 20K', count: 2, denomination: '20000' }, { name: 'Voucher 37K', count: 1, denomination: '37000' }, undefined];
  expect([s.change, s.payments.map((p: Row) => p.voucher)]).toEqual(['27000', to]);
  const d = await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${s.sale_id}`)) as Row;
  expect([d.payments.map((p: Row) => [p.method, p.amount]), d.payments.map((p: Row) => p.voucher), d.vouchers.used]).toEqual([[['VOUCHER', '40000'], ['VOUCHER', '37000'], ['TM', '23000']], to, []]);
  await pump(T); await skipWait(T); await deliver(T);
  const g = (await deliveries(T)).filter((x) => x.doc_ref === s.sale_id).at(-1)! as Row;
  expect([g.status, g.payload.payments.map((p: Row) => [p.methodCode, p.amount, p.reference ?? ''])]).toEqual(['posted', [['PMH-20K', 40000, '20K*2'], ['VOUCHER', 37000, '37K*1'], ['TM', 23000, '']]]);
});

it('sai mệnh giá, sai số tờ, loại lạ, loại đã ngừng, loại của chi nhánh khác, lặp loại, gắn loại vào tiền mặt, thừa tiền: từ chối và không ghi đơn', async () => {
  const n = await soDon(), tm = (amount: string) => ({ method: 'TM', amount });
  expect([
    await loi(ban([giay('20K', '50000', 2), tm('50000')])), await loi(ban([giay('20K', '40000', 3), tm('60000')])), await loi(ban([giay('99K', '40000', 2), tm('60000')])), await loi(ban([giay('CU', '100000', 2)])),
    await loi(ban([giay('37K', '37000', 1), tm('63000')], Q2)), await loi(ban([giay('20K', '40000', 2), giay('20K', '60000', 3)])), await loi(ban([giay('20K', '100000', 5, { method: 'TM' })])), await loi(ban([giay('20K', '120000', 6)])),
  ]).toEqual([[400, 'VOUCHER_DENOMINATION'], [400, 'VOUCHER_COUNT'], [400, 'VOUCHER_TYPE_UNKNOWN'], [400, 'VOUCHER_TYPE_UNKNOWN'], [400, 'VOUCHER_TYPE_UNKNOWN'], [400, 'PAYMENT_METHOD_DUPLICATE'], [400, 'VOUCHER_COUNT'], [400, 'PAYMENT_MISMATCH']]);
  expect(await soDon()).toBe(n);
});

// [2026-12-28 01:45 AM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER-GIAY
it('đổi hàng: khách bù phần chênh bằng voucher giấy và tiền mặt; đối trừ không thành voucher; sai số tờ thì cả phiếu trả cũng không ghi', async () => {
  const s = await k.ok(ban([{ method: 'TM', amount: '100000' }])) as Row;
  const doi = (count: number) => k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q1, return: { sale_no: s.sale_no, lines: [{ line_key: '1', qty: '1' }], reason: 'Khách đổi' }, order: { lines: [{ line_key: 'n1', item_id: AO, qty: '2' }], payments: [giay('20K', '40000', count), { method: 'TM', amount: '60000' }] } });
  const n = await soDon(), tra = async () => (await q<{ n: string }>('SELECT count(*)::text AS n FROM kiot_return WHERE tenant_id = $1', [T]))[0]!.n, tr = await tra();
  expect([await loi(doi(3)), await soDon(), await tra()]).toEqual([[400, 'VOUCHER_COUNT'], n, tr]);
  const x = await k.ok(doi(2)) as Row, m = (x.order ?? x.sale) as Row;
  expect([m.totals.total, m.offset, m.payments.map((p: Row) => [p.method, p.amount, p.voucher?.count])]).toEqual(['200000', '100000', [['VOUCHER', '40000', 2], ['TM', '60000', undefined]]]);
  for (let i = 0; i < 3; i++) { await pump(T); await skipWait(T); await deliver(T); } // đơn mới chờ phiếu trả vào sổ trước
  const g = (await deliveries(T)).filter((d) => d.doc_ref === m.sale_id).at(-1)! as Row;
  expect([g.status, g.payload.payments.map((p: Row) => [p.methodCode, p.amount])]).toEqual(['posted', [['PMH-20K', 40000], ['TM', 60000]]]);
});

it('voucher giấy cùng phần chờ chuyển khoản: đơn chờ đã thu đúng số voucher, tiền về thì đủ; ngừng nhận loại sau khi bán thì đơn cũ vẫn xem đúng', async () => {
  const s = await k.ok(k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q1, lines: [{ line_key: '1', item_id: AO, qty: '1' }], payments: [giay('37K', '37000', 1), { method: 'QR', amount: '63000' }], qr_wait: true })) as Row;
  expect([s.sale_status, s.paid_total, s.qr.amount]).toEqual(['awaiting_payment', '37000', '63000']);
  await q('UPDATE kiot_voucher_giay SET dang_dung = false, ten = $2 WHERE tenant_id = $1 AND ma = $3', [T, 'Tên mới', '37K']);
  const d = await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${s.sale_id}`)) as Row;
  expect(d.payments.find((p: Row) => p.method === 'VOUCHER').voucher).toEqual({ name: 'Voucher 37K', count: 1, denomination: '37000' });
});
