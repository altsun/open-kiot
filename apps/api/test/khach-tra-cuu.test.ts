// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:04 PM Johnny Chu - Chu Hoàng Anh] L1-TRA-CUU — tra cứu lịch sử mua ở mọi chi nhánh: số đơn, tiền, lần mua gần nhất từng nơi. API thật trên PostgreSQL thử.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khung } from './quy-khung.js';

const A = 330000 + (Date.now() % 9000), B = A + 10000;
let k: Awaited<ReturnType<typeof khung>>;
let ITEM = '';
const Q = (cn: string) => `TC${cn}${k.RUN}`;
const ban = (cn: string, n: number, o: object = {}) => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q(cn), lines: [{ line_key: '1', item_id: ITEM, qty: String(n) }], payments: [{ method: 'TM', amount: `${n}00000` }], partner_code: 'KH01', ...o }));
const tra = (them = '', ten = 'tn', code = 'KH01') => k.goi(ten, 'GET', `/kiot/khach/${code}/tra-cuu${them}`);

beforeAll(async () => {
  k = await khung('kiottc', { ql: { tenant: A, role: 'kiot_quan_ly' }, tn: { tenant: A, role: 'kiot_thu_ngan' }, khac: { tenant: B, role: 'kiot_quan_ly' }, xem: { tenant: A, role: 'kiot_thu_ngan', bo: ['kiot:ban-hang-lap'] } });
  for (const cn of ['', 'CN2']) await k.quay(A, Q(cn), `TC${k.RUN}`, cn);
  ITEM = await k.hang('ql', `TC${k.RUN}`, `TC${k.RUN}`, '1000');
  await k.ok(k.goi('ql', 'POST', '/catalog/partner', { code: 'KH01', name: 'Chị Tám', phone: '0944000001', kind: 'customer' }));
});
afterAll(() => k?.dong());

describe('L1-TRA-CUU khách mua ở mọi chi nhánh', () => {
  it('chưa mua gì: có thẻ khách, không có chi nhánh nào', async () => {
    expect(await k.ok(tra())).toMatchObject({ customer: { code: 'KH01', name: 'Chị Tám' }, branches: [], orders: 0, sum_total: '0', last_order_at: null, total: 0, pages: 1, items: [] });
  });

  it('cộng theo từng chi nhánh, nơi mua gần nhất đứng trước; đơn huỷ không tính vào số đơn, đơn chờ tiền không cộng tiền', async () => {
    const a = await ban('', 2), b = await ban('CN2', 3), c = await ban('CN2', 1);
    const cho = await ban('CN2', 1, { payments: [{ method: 'QR', amount: '100000' }], qr_wait: true });
    await ban('', 5, { partner_code: undefined }); // khách lẻ
    const r = await k.ok(tra());
    expect(r.branches.map((x: Record<string, unknown>) => [x.chi_nhanh, x.orders, x.total])).toEqual([['CN2', 3, '400000'], ['', 1, '200000']]);
    expect([r.orders, r.sum_total, r.total]).toEqual([4, '600000', 4]);
    expect(r.last_order_at).toBe(r.items[0].created_at);
    expect(r.items.map((x: Record<string, unknown>) => [x.sale_no, x.chi_nhanh, x.items, x.total, x.bill_z])).toEqual([[cho.sale_no, 'CN2', '1', '100000', false], [c.sale_no, 'CN2', '1', '100000', false], [b.sale_no, 'CN2', '3', '300000', false], [a.sale_no, '', '2', '200000', false]]);
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${cho.sale_id}/huy`, {}));
    const sau = await k.ok(tra());
    expect([sau.orders, sau.sum_total, sau.total]).toEqual([3, '600000', 4]);
    expect(sau.items[0]).toMatchObject({ sale_no: cho.sale_no, sale_status: 'voided' });
  });

  it('lọc một chi nhánh (kể cả chi nhánh chưa đặt mã) chỉ đổi danh sách đơn; chia trang không sót', async () => {
    const r = await k.ok(tra('?chi_nhanh='));
    expect([r.total, r.items.length, r.orders, r.branches.length]).toEqual([1, 1, 3, 2]);
    const t1 = await k.ok(tra('?chi_nhanh=CN2&page_size=2')), t2 = await k.ok(tra('?chi_nhanh=CN2&page_size=2&page=2'));
    expect([t1.total, t1.pages, t1.items.length, t2.items.length]).toEqual([3, 2, 2, 1]);
    expect((await k.ok(tra('?chi_nhanh=KHONGCO'))).total).toBe(0);
  });

  it('không tra được khách của cửa hàng khác, mã lạ, hoặc khi không có quyền bán', async () => {
    expect((await tra('', 'khac')).statusCode).toBe(404);
    expect((await tra('', 'tn', 'LA')).statusCode).toBe(404);
    expect((await tra('', 'xem')).statusCode).toBe(403);
  });
});
