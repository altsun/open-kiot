// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:51 PM Johnny Chu - Chu Hoàng Anh] L2-KH — khách tại quầy: tìm, kiểm khách mới (trùng SĐT mở khách cũ), lịch sử mua. API thật trên PostgreSQL thử.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 970000 + (Date.now() % 9000), B = A + 10000;
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', ITEM = '';
interface C { code: string; name: string; phone: string; order_count: number; total_spent: string; credit_sold: string; in_catalog: boolean; last_order_at: string | null }
const ban = (o: object, gia = 1, ten = 'tn') => k.ok(k.goi(ten, 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: ITEM, qty: String(gia) }], payments: [{ method: 'TM', amount: `${gia}00000` }], ...o }));
const tim = async (q: string, them = '', ten = 'tn') => (await k.ok(k.goi(ten, 'GET', `/kiot/khach?q=${encodeURIComponent(q)}${them}`))).items as C[];
const ma = async (q: string, them = '') => (await tim(q, them)).map((c) => c.code);
const duong = (phone: string, name: string) => `/kiot/khach/kiem?phone=${encodeURIComponent(phone)}&name=${encodeURIComponent(name)}`;
const kiem = (phone: string, name: string) => k.ok(k.goi('tn', 'GET', duong(phone, name)));
const dem = async (code: string) => Number((await pgq('SELECT count(*)::int AS n FROM cc_partners WHERE tenant_id = $1 AND code = $2', [A, code]))[0]!.n);

beforeAll(async () => {
  k = await khung('kiotkh', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, khac: { tenant: B, role: 'kiot_quan_ly' }, xem: { tenant: A, role: 'kiot_thu_ngan', bo: ['kiot:ban-hang-lap'] } });
  Q = `KH${k.RUN}`;
  await k.quay(A, Q, `KK${k.RUN}`);
  ITEM = await k.hang('ql', `KH${k.RUN}`, `KK${k.RUN}`, '1000');
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, reason: 'thử khách' }));
  for (const p of [{ code: 'KH001', name: 'Nguyễn Thị Đào', phone: '0911 222.333', address: '1 Lê Lợi', tax_code: '0101234567', email: 'dao@example.com', kind: 'customer' },
    { code: 'KH002', name: 'Trần Văn Đạo', phone: '0911222334', kind: 'both' }, { code: 'NCC01', name: 'Đào Nhà Cung Cấp', phone: '0911222335', kind: 'supplier' },
    { code: 'KHCU', name: 'Đào Lưu Trữ', phone: '0911222336', kind: 'customer' }]) {
    const r = await k.ok(k.goi('ql', 'POST', '/catalog/partner', p));
    if (p.code === 'KHCU') await k.ok(k.goi('ql', 'POST', `/catalog/partner/${r.id}/archive`, {}));
  }
});
afterAll(() => k?.dong());

describe('L2-KH tìm khách', () => {
  it('tên không dấu đủ mọi từ, không kể hoa thường; mã; bỏ nhà cung cấp và khách đã lưu trữ', async () => {
    expect(await ma('dao')).toEqual(['KH001', 'KH002']);
    expect(await ma('ĐÀO nguyen')).toEqual(['KH001']);
    expect(await ma('Đạo'.normalize('NFD'))).toEqual(['KH001', 'KH002']);
    expect(await ma('kh00')).toEqual(['KH001', 'KH002']);
    expect(await ma('ncc01')).toEqual([]);
    expect(await ma('%')).toEqual([]);
    expect(await ma('_____')).toEqual([]);
    expect((await tim('kh001'))[0]).toEqual({ code: 'KH001', name: 'Nguyễn Thị Đào', phone: '0911 222.333', address: '1 Lê Lợi', tax_code: '0101234567', email: 'dao@example.com', birthday: null, in_catalog: true, order_count: 0, total_spent: '0', credit_sold: '0', last_order_at: null, tier: '' });
  });

  it('SĐT: một phần, có dấu ngăn, +84; trùng đúng đứng đầu; khách chỉ có trên đơn cũng ra', async () => {
    expect(await ma('0911222')).toEqual(['KH001', 'KH002']);
    expect(await ma('+84 911 222 334')).toEqual(['KH002']);
    expect(await ma('0911.222.333')).toEqual(['KH001']);
    expect(await ma('222335')).toEqual([]);
    await ban({ partner_name: 'Anh Zũng', partner_phone: '0922000001' });
    expect(await tim('zung')).toMatchObject([{ code: '0922000001', phone: '0922000001', in_catalog: false, order_count: 1, total_spent: '100000' }]);
    await k.ok(k.goi('ql', 'POST', '/catalog/partner', { code: 'DAI', name: 'An', phone: '09220000019', kind: 'customer' }));
    expect((await ma('0922000001')).slice(0, 2)).toEqual(['0922000001', 'DAI']); // "An" đứng trước theo tên, nhưng SĐT trùng đúng lên đầu
  });

  it('ô trống: khách mua gần nhất trước; số đơn, tiền, nợ chỉ tính đơn hoàn tất; khách lẻ không có', async () => {
    await ban({ partner_code: 'KH001' }, 2);
    await ban({ partner_code: 'KH002', payments: [{ method: 'TM', amount: '30000' }], debt: '70000' });
    await ban({}); // khách lẻ
    const cho = await ban({ partner_code: 'KH001', payments: [{ method: 'QR', amount: '100000' }], qr_wait: true });
    const l = await tim('');
    expect(l.map((c) => c.code)).toEqual(['KH002', 'KH001', '0922000001']);
    expect(l[0]).toMatchObject({ order_count: 1, total_spent: '100000', credit_sold: '70000' });
    expect(l[1]).toMatchObject({ order_count: 1, total_spent: '200000', credit_sold: '0' });
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${cho.sale_id}/huy`, {}));
    expect((await tim('', '&limit=1')).map((c) => c.code)).toEqual(['KH002']);
    expect((await tim('kh001'))[0]!.order_count).toBe(1);
  });

  it('khách mua hôm nay: chỉ đơn hôm nay, gom theo khách, mua sau đứng trước', async () => {
    await ban({ partner_code: 'KH002' }, 3);
    await pgq('UPDATE kiot_sale SET business_date = $2 WHERE tenant_id = $1 AND (partner_code = $3 OR total = 100000 AND partner_code = $4)', [A, day(-1), '0922000001', 'KH002'], true);
    const l = await tim('', '&today=1');
    expect(l.map((c) => [c.code, c.order_count, c.total_spent])).toEqual([['KH002', 1, '300000'], ['KH001', 1, '200000']]);
    expect(await ma('dao nguyen', '&today=1')).toEqual(['KH001']);
    expect(await ma('0922', '&today=1')).toEqual([]);
    expect((await tim('kh002'))[0]).toMatchObject({ order_count: 2, total_spent: '400000' });
  });

  it('cửa hàng khác không thấy khách của nhau; không có quyền bán thì không tra được', async () => {
    expect(await tim('dao', '', 'khac')).toEqual([]);
    expect(await tim('', '', 'khac')).toEqual([]);
    expect((await k.goi('khac', 'GET', '/kiot/khach/KH001/don')).statusCode).toBe(404);
    expect((await k.goi('xem', 'GET', '/kiot/khach?q=dao')).statusCode).toBe(403);
    expect((await k.goi('xem', 'GET', duong('0933000001', 'X'))).statusCode).toBe(403);
  });
});

describe('L2-KH kiểm khách mới', () => {
  it('SĐT mới: trả khách mã = SĐT để chọn vào đơn, chưa ghi gì; đơn đầu tiên xong thì tra ra khách đó', async () => {
    expect(await kiem('+84 944 000 001', ' Chị Lan ')).toMatchObject({ status: 'new', customer: { code: '0944000001', name: 'Chị Lan', phone: '0944000001', in_catalog: false, order_count: 0 } });
    expect(await tim('0944000001')).toEqual([]);
    await ban({ partner_name: 'Chị Lan', partner_phone: '0944000001', payments: [], debt: '100000' });
    expect(await tim('0944000001')).toMatchObject([{ code: '0944000001', credit_sold: '100000', order_count: 1 }]);
    expect(await dem('0944000001')).toBe(0);
  });

  it('SĐT đã có trong danh mục hoặc trên đơn cũ: mở khách cũ, giữ tên cũ; mã trùng SĐT được ưu tiên', async () => {
    expect(await kiem('0911222333', 'Người khác')).toMatchObject({ status: 'exists', customer: { code: 'KH001', name: 'Nguyễn Thị Đào', in_catalog: true } });
    expect(await kiem('0922000001', 'Tên mới')).toMatchObject({ status: 'exists', customer: { code: '0922000001', name: 'Anh Zũng', in_catalog: false, order_count: 1 } });
    for (const p of [{ code: '0-A01', name: 'Mã khác', phone: '0966000001', kind: 'customer' }, { code: '0966000001', name: 'Mã là SĐT', phone: '', kind: 'customer' }]) await k.ok(k.goi('ql', 'POST', '/catalog/partner', p));
    expect((await kiem('0966000001', 'A')).customer.name).toBe('Mã là SĐT');
  });

  it('từ chối: SĐT không đủ 10 số, 11 số, thiếu tên, SĐT của nhà cung cấp hoặc khách đã lưu trữ', async () => {
    const loi = async (phone: string, name: string) => { const r = await k.goi('tn', 'GET', duong(phone, name)); return [r.statusCode, r.json().error.details.code]; };
    for (const p of ['090912345', '09091234567', '9909123456', '']) expect(await loi(p, 'A')).toEqual([400, 'BAD_PHONE']);
    expect(await loi('0955000001', ' ')).toEqual([400, 'MISSING_NAME']);
    for (const p of ['0911222335', '0911222336']) expect(await loi(p, 'A')).toEqual([409, 'PARTNER_UNUSABLE']);
  });
});

describe('L2-KH lịch sử mua', () => {
  it('mới nhất trước, đủ mọi đơn của khách qua các trang; đơn huỷ có trong danh sách nhưng không cộng tiền, không còn nợ', async () => {
    const xem = (q = '') => k.ok(k.goi('tn', 'GET', `/kiot/khach/KH002/don${q}`));
    const huy = await ban({ partner_code: 'KH002', payments: [{ method: 'QR', amount: '60000' }], debt: '40000', qr_wait: true });
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${huy.sale_id}/huy`, {}));
    const all = await xem();
    expect(all).toMatchObject({ total: 3, sum_total: '400000', page: 1, customer: { code: 'KH002', order_count: 2 } });
    expect(all.items.map((o: Record<string, string>) => [o.sale_status, o.total, o.paid_total, o.debt])).toEqual([['voided', '100000', '0', '0'], ['confirmed', '300000', '300000', '0'], ['confirmed', '100000', '30000', '70000']]);
    expect(all.items[0]).toMatchObject({ sale_id: huy.sale_id, quay: Q, created_by_name: 'tn' });
    expect([...(await xem('?page_size=2')).items, ...(await xem('?page_size=2&page=2')).items]).toEqual(all.items);
    expect((await k.goi('tn', 'GET', '/kiot/khach/KHACH-LE/don')).statusCode).toBe(404);
    expect((await k.ok(k.goi('tn', 'GET', '/kiot/khach/0-A01/don')))).toMatchObject({ total: 0, sum_total: '0', items: [] });
  });
});
