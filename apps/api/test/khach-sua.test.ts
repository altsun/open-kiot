// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:02 PM Johnny Chu - Chu Hoàng Anh] L2-KSN — thêm khách không cần đơn, sửa khách tại quầy: trùng SĐT, công tắc, ô trống giữ giá trị cũ, danh mục sửa sau thì thắng. API thật trên PostgreSQL thử.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 990000 + (Date.now() % 9000), B = A + 10000;
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', ITEM = '';
type Row = Record<string, any>;
const them = (o: object, ten = 'tn') => k.goi(ten, 'POST', '/kiot/khach', o);
const sua = (code: string, o: object, ten = 'tn') => k.goi(ten, 'PUT', `/kiot/khach/${code}`, o);
const tim = async (q: string, ten = 'tn'): Promise<Row[]> => (await k.ok(k.goi(ten, 'GET', `/kiot/khach?q=${encodeURIComponent(q)}`))).items;
const mot = async (code: string) => (await tim(code)).find((c) => c.code === code)!;
const loi = async (r: ReturnType<typeof them>) => { const x = await r; return [x.statusCode, x.json().error?.details?.code]; };
const ban = (o: object): Promise<Row> => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: ITEM, qty: '1' }], payments: [{ method: 'TM', amount: '100000' }], ...o }));
const dem = async () => (await pgq('SELECT (SELECT count(*) FROM kiot_khach WHERE tenant_id = $1)::int AS quay, (SELECT count(*) FROM cc_partners WHERE tenant_id = $1)::int AS dm', [A]))[0]!;

beforeAll(async () => {
  k = await khung('kiotks', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' }, khac: { tenant: B, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] } });
  Q = `KS${k.RUN}`;
  await k.quay(A, Q, `KT${k.RUN}`);
  ITEM = await k.hang('ql', `KS${k.RUN}`, `KT${k.RUN}`, '1000');
  for (const ten of ['ql', 'khac']) await k.ok(k.goi(ten, 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, reason: 'thử khách' }));
  for (const p of [{ code: 'KH001', name: 'Nguyễn Thị Đào', phone: '0911222333', address: '1 Lê Lợi', tax_code: '0101234567', email: 'dao@example.com', kind: 'customer' }, { code: 'NCC01', name: 'Nhà Cung Cấp', phone: '0911222335', kind: 'supplier' },
    { code: 'KHCU', name: 'Lưu Trữ', phone: '0911222336', kind: 'customer' }]) {
    const r = await k.ok(k.goi('ql', 'POST', '/catalog/partner', p));
    if (p.code === 'KHCU') await k.ok(k.goi('ql', 'POST', `/catalog/partner/${r.id}/archive`, {}));
  }
});
afterAll(() => k?.dong());

describe('L2-KSN thêm khách không cần đơn', () => {
  it('khách mới: mã = SĐT, tra ra ngay khi chưa mua gì, bán ghi nợ theo mã không phải nhập lại; danh mục của lõi không đổi', async () => {
    const n = await dem();
    const r = await k.ok(them({ phone: '+84 944 000 001', name: ' Chị Lan ', address: '5 Hai Bà Trưng', tax_code: '001234567890', email: 'lan@example.com', birthday: '1990-02-28' }));
    expect(r).toEqual({ status: 'new', message: 'Đã thêm khách Chị Lan (0944000001)', customer: { code: '0944000001', name: 'Chị Lan', phone: '0944000001', address: '5 Hai Bà Trưng', tax_code: '001234567890', email: 'lan@example.com',
      birthday: '1990-02-28', in_catalog: false, order_count: 0, total_spent: '0', credit_sold: '0', last_order_at: null } });
    expect(await tim('chi lan')).toEqual([{ ...r.customer, tier: '' }]);
    expect(await dem()).toEqual({ quay: (n.quay as number) + 1, dm: n.dm });
    await ban({ partner_code: '0944000001', payments: [], debt: '100000' });
    expect(await tim('0944000001')).toMatchObject([{ name: 'Chị Lan', address: '5 Hai Bà Trưng', order_count: 1, credit_sold: '100000' }]);
  });

  it('SĐT đã có: trả khách cũ, không đổi gì; khách chỉ có trên đơn thì giữ tên cũ và nhận thông tin mới', async () => {
    const n = await dem();
    expect(await k.ok(them({ phone: '0911222333', name: 'Người khác', address: 'Khác' }))).toMatchObject({ status: 'exists', customer: { code: 'KH001', name: 'Nguyễn Thị Đào', address: '1 Lê Lợi' } });
    expect(await k.ok(them({ phone: '0944000001', name: 'Tên khác' }))).toMatchObject({ status: 'exists', customer: { name: 'Chị Lan', address: '5 Hai Bà Trưng' } });
    expect(await dem()).toEqual(n);
    await ban({ partner_name: 'Anh Zũng', partner_phone: '0922000001' });
    expect(await k.ok(them({ phone: '0922000001', name: 'Dũng', address: '9 Lý Thường Kiệt' }))).toMatchObject({ status: 'exists', customer: { name: 'Anh Zũng', address: '9 Lý Thường Kiệt', order_count: 1 } });
    expect((await tim('0922000001')).length).toBe(1);
  });

  it('hai quầy thêm cùng SĐT một lúc: một khách, nơi sau nhận khách đã có', async () => {
    for (let i = 0; i < 3; i++) {
      const phone = `093300000${i}`, r = await Promise.all([k.ok(them({ phone, name: 'Quầy một' })), k.ok(them({ phone, name: 'Quầy hai' }, 'ql'))]);
      expect(r.map((x) => x.status).sort()).toEqual(['exists', 'new']);
      expect(r[0]!.customer.name).toBe(r[1]!.customer.name);
    }
  });

  it('từ chối: thiếu tên, SĐT sai, MST sai, email sai, ngày sinh không có thật, SĐT của nhà cung cấp hoặc khách đã lưu trữ', async () => {
    const n = await dem(), ok = { phone: '0944000009', name: 'A' };
    expect(await loi(them({ ...ok, name: ' ' }))).toEqual([400, 'MISSING_NAME']);
    for (const phone of ['094400000', '09440000091']) expect(await loi(them({ ...ok, phone }))).toEqual([400, 'BAD_PHONE']);
    for (const birthday of ['2023-02-29', '1899-12-31', day(1)]) expect(await loi(them({ ...ok, birthday }))).toEqual([400, 'BAD_BIRTHDAY']);
    for (const o of [{ tax_code: '12345678901' }, { tax_code: '0101234567-1' }, { email: 'a b@x.vn' }, { email: 'khong-co-a-cong' }, { birthday: '28/02/1990' }]) expect((await them({ ...ok, ...o })).statusCode).toBe(400);
    for (const phone of ['0911222335', '0911222336']) expect(await loi(them({ ...ok, phone }))).toEqual([409, 'PARTNER_UNUSABLE']);
    expect(await dem()).toEqual(n);
  });
});

describe('L2-KSN sửa khách tại quầy', () => {
  it('cửa hàng chưa bật thì không sửa được; bật rồi: ô trống giữ giá trị cũ, SĐT không đổi, đơn sau mang tên mới còn đơn cũ giữ tên cũ', async () => {
    expect((await sua('KH001', { name: 'Đào mới' })).statusCode).toBe(403);
    const cu = await ban({ partner_code: 'KH001' });
    expect((await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { customer_edit: true, reason: 'cho sửa khách' }))).customer_edit).toBe(true);
    const r = await k.ok(sua('KH001', { name: 'Nguyễn Thị Đào Hồng', address: '', email: 'hong@example.com', phone: '0999999999' }));
    expect(r).toMatchObject({ code: 'KH001', name: 'Nguyễn Thị Đào Hồng', phone: '0911222333', address: '1 Lê Lợi', tax_code: '0101234567', email: 'hong@example.com', in_catalog: true, order_count: 1 });
    expect(await tim('dao hong')).toEqual([{ ...r, tier: '' }]);
    const moi = await ban({ partner_code: 'KH001' }), ten = async (id: string) => (await pgq('SELECT partner_name FROM kiot_sale WHERE doc_ref = $1', [id]))[0]!.partner_name;
    expect([await ten(cu.sale_id), await ten(moi.sale_id)]).toEqual(['Nguyễn Thị Đào', 'Nguyễn Thị Đào Hồng']);
    await k.ok(sua('KH001', { name: 'Nguyễn Thị Đào Hồng', birthday: '1988-05-01' }));
    expect(await mot('KH001')).toMatchObject({ email: 'hong@example.com', birthday: '1988-05-01' });
  });

  it('quản lý sửa trong danh mục sau đó: trường vừa sửa theo danh mục, trường khác vẫn theo quầy', async () => {
    await pgq("UPDATE cc_partners SET name = 'Đào Danh Mục', version = version + 1 WHERE tenant_id = $1 AND code = 'KH001'", [A]);
    expect(await mot('KH001')).toMatchObject({ name: 'Đào Danh Mục', email: 'hong@example.com', birthday: '1988-05-01' });
    expect(await k.ok(sua('KH001', { name: 'Đào Quầy' }))).toMatchObject({ name: 'Đào Quầy', email: 'hong@example.com', birthday: '1988-05-01' });
  });

  it('khách quầy khai rồi được đưa vào danh mục: danh mục quyết định tên, thông tin danh mục còn trống lấy của quầy', async () => {
    await k.ok(k.goi('ql', 'POST', '/catalog/partner', { code: '0944000001', name: 'Trần Thị Lan', phone: '0944000001', kind: 'customer' }));
    expect(await tim('0944000001')).toMatchObject([{ name: 'Trần Thị Lan', address: '5 Hai Bà Trưng', tax_code: '001234567890', birthday: '1990-02-28', in_catalog: true, order_count: 1 }]);
  });

  it('sửa được khách chỉ có trên đơn; từ chối khách lẻ, mã lạ, thiếu tên, nhà cung cấp, khách đã lưu trữ, khách của cửa hàng khác', async () => {
    await ban({ partner_name: 'Cô Ba', partner_phone: '0922000002' });
    expect(await k.ok(sua('0922000002', { name: 'Cô Ba Bán Phở' }))).toMatchObject({ name: 'Cô Ba Bán Phở', phone: '0922000002', in_catalog: false, order_count: 1 });
    for (const code of ['KHACH-LE', 'KHONGCO']) expect((await sua(code, { name: 'A' })).statusCode).toBe(404);
    expect(await loi(sua('KH001', { name: ' ' }))).toEqual([400, 'MISSING_NAME']);
    for (const code of ['NCC01', 'KHCU']) expect(await loi(sua(code, { name: 'A' }))).toEqual([409, 'PARTNER_UNUSABLE']);
    await k.ok(k.goi('khac', 'PUT', '/kiot/cai-dat/ban-hang', { customer_edit: true, reason: 'cho sửa khách' }));
    expect((await sua('0922000002', { name: 'A' }, 'khac')).statusCode).toBe(404);
    expect(await tim('0922000002', 'khac')).toEqual([]);
  });
});
