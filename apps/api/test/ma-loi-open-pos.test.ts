// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 07:04 PM Johnny Chu - Chu Hoàng Anh] L3-MA-LOI — bảng đối chiếu mã lỗi hợp đồng Open POS (open-pos@104b3075:react/packages/pos-core/src/errors.ts:3-29) với mã Kiot, gọi API thật trên PostgreSQL cho từng mã.
//   Khác biệt cố ý: lỗi dữ liệu và luật bán là 400 ở lõi (Open POS 422); lệch số tiền QR là 400 (Open POS 409); cùng khoá khác nội dung là 409 (Open POS 422).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

/** Mã Open POS → [HTTP ở Open POS, mã Kiot, HTTP ở Kiot]. */
const BANG = {
  VALIDATION_ERROR: [422, 'VALIDATION_ERROR', 400], UNAUTHORIZED: [401, 'UNAUTHORIZED', 401], FORBIDDEN: [403, 'FORBIDDEN', 403], NOT_FOUND: [404, 'NOT_FOUND', 404],
  CONFLICT: [409, 'CONFLICT', 409], PERIOD_LOCKED: [409, 'BOOK_CLOSED', 409], OUT_OF_STOCK: [409, 'STOCK_INSUFFICIENT', 409], PRICE_CHANGED: [409, 'PRICE_CHANGED', 409],
  TAX_NOT_DECLARED: [422, 'ITEM_NOT_SELLABLE', 400], NOT_SELLABLE: [422, 'ITEM_NOT_FOR_SALE', 400], GIFT_NOT_APPROVED: [409, 'MANUAL_DENIED', 403], GIFT_TAX_SKU: [422, 'GIFT_TAX_SKU', 400],
  BELOW_MIN_TOTAL: [422, 'BELOW_MIN_TOTAL', 400], CASH_INSUFFICIENT: [422, 'TENDERED_TOO_LOW', 400], SALE_WINDOW_CLOSED: [403, 'SALE_WINDOW_CLOSED', 403], RETURN_EXPIRED: [422, 'RETURN_EXPIRED', 400],
  QR_EXPIRED: [409, 'QR_EXPIRED', 409], PAYMENT_MISMATCH: [409, 'PAYMENT_MISMATCH', 400], IDEMPOTENCY_MISMATCH: [422, 'IDEMPOTENCY_CONFLICT', 409],
} as const;
type Ma = keyof typeof BANG;
/** Mã không có lời gọi lỗi riêng ở đây, kèm lý do. Trong mã Open POS cả năm chỉ có tên và câu chữ, hoặc do bản giả lập trả ra. */
const KHONG_GOI = {
  PROMOTION_INCOMPLETE: 'chỉ khai tên ở Open POS; quà chương trình tặng thiếu ở Kiot trả GIFT_REASON_REQUIRED 400, xem khuyen-mai.test.ts',
  DUPLICATE_SALE_SUSPECTED: 'chỉ khai tên ở Open POS; Kiot chặn đơn trùng bằng khoá gửi lại, xem ca gửi hai lần cùng lúc',
  APPROVAL_REQUIRED: 'chỉ khai tên ở Open POS; Kiot trả RETURN_EXPIRED cho phiếu trả cần duyệt, FORBIDDEN cho việc thiếu quyền',
  SOURCE_A_UNAVAILABLE: 'hàng hoá nằm trong CSDL của Kiot; CSDL chưa sẵn sàng thì NOT_READY 503, xem khung-api.test.ts',
  IN_PROGRESS: 'lõi giữ lời gọi sau tới khi lời gọi đầu xong rồi trả đúng đơn đó, máy bán không phải tự hỏi lại; xem ca gửi hai lần cùng lúc',
} as const;
const OPEN_POS = 'VALIDATION_ERROR UNAUTHORIZED FORBIDDEN NOT_FOUND CONFLICT PERIOD_LOCKED OUT_OF_STOCK PRICE_CHANGED TAX_NOT_DECLARED NOT_SELLABLE PROMOTION_INCOMPLETE GIFT_NOT_APPROVED GIFT_TAX_SKU DUPLICATE_SALE_SUSPECTED BELOW_MIN_TOTAL CASH_INSUFFICIENT SALE_WINDOW_CLOSED RETURN_EXPIRED QR_EXPIRED PAYMENT_MISMATCH APPROVAL_REQUIRED IN_PROGRESS IDEMPOTENCY_MISMATCH SOURCE_A_UNAVAILABLE'.split(' ');

const A = 1_610_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', AO = '', IT = '', CAM = '', TRAN = '';
type Row = Record<string, any>;
type Tra = Awaited<ReturnType<typeof k.goi>>;
const dong = (item_id: string, qty = '1', them: Row = {}) => ({ line_key: '1', item_id, qty, ...them });
const ban = (o: Row = {}, idem?: string, ten = 'ql') => k.goi(ten, 'POST', '/kiot/ban-hang', { quay: Q, lines: [dong(AO)], payments: [{ method: 'TM', amount: '100000' }], ...o }, idem);
const cai = (o: Row) => k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-hang', { ...o, reason: 'thử mã lỗi' }));
const lui = (s: Row, n: number) => pgq('UPDATE kiot_sale SET business_date = $1 WHERE doc_ref = $2', [day(-n), s.sale_id]);
const choQr = () => k.ok(ban({ payments: [{ method: 'QR', amount: '100000' }], qr_wait: true }));
const xacNhan = (s: Row, amount: string) => k.goi('ql', 'POST', `/kiot/ban-hang/${s.sale_id}/qr/xac-nhan`, { amount });
const gio = (h: number) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' }).format(new Date(Date.now() + h * 3600_000));
const khung_ = (open: string, close: string) => k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/khung-gio', { branch: 'CN1', open, close }));
const soDon = async () => (await pgq('SELECT count(*)::int AS n FROM kiot_sale WHERE tenant_id = $1', [A]))[0]!.n;

/** Mỗi mã một lời gọi thật làm nó xảy ra. */
const GOI: Record<Ma, () => Promise<Tra>> = {
  VALIDATION_ERROR: () => ban({ lines: 'sai' }),
  UNAUTHORIZED: () => k.app.inject({ method: 'GET', url: '/api/v1/kiot/ban-hang' }),
  FORBIDDEN: () => k.goi('tn', 'PUT', '/kiot/cai-dat/ban-hang', { sell_on_credit: true, reason: 'thử' }),
  NOT_FOUND: () => k.goi('ql', 'GET', `/kiot/ban-hang/kiot.sale:${'0'.repeat(26)}`),
  CONFLICT: async () => { const s = await k.ok(ban()); return k.goi('ql', 'POST', `/kiot/ban-hang/${s.sale_id}/dong/1/bill-z`, {}); },
  PERIOD_LOCKED: async () => {
    const s = await k.ok(ban({ payments: [], debt: '100000', partner_name: 'Khách Mẫu', partner_phone: '0900000161' }));
    await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/khoa-so', { branch: 'CN1', at: new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 19), reason: 'chốt số liệu' }));
    const r = await k.goi('ql', 'POST', '/kiot/thu-no', { quay: Q, partner_code: '0900000161', sale_id: s.sale_id, payments: [{ method: 'TM', amount: '10000' }] });
    await pgq('DELETE FROM kiot_khoa_so WHERE tenant_id = $1', [A]);
    return r;
  },
  OUT_OF_STOCK: () => ban({ lines: [dong(IT, '3')], payments: [{ method: 'TM', amount: '300000' }] }),
  PRICE_CHANGED: () => ban({ expected_total: '99000' }),
  TAX_NOT_DECLARED: () => ban({ lines: [dong(TRAN)] }),
  NOT_SELLABLE: () => ban({ lines: [dong(CAM)] }),
  GIFT_NOT_APPROVED: () => ban({ lines: [dong(AO), { ...dong(AO, '1', { is_gift: true, manual_reason: 'tặng khách' }), line_key: '2' }] }, undefined, 'tn'),
  GIFT_TAX_SKU: async () => {
    await cai({ gift_tax_block: true });
    const r = await ban({ lines: [dong(AO), { ...dong(AO, '1', { is_gift: true, manual_reason: 'tặng khách' }), line_key: '2' }] });
    await cai({ gift_tax_block: false });
    return r;
  },
  BELOW_MIN_TOTAL: () => ban({ lines: [dong(AO, '1', { discount_gross: '99500', manual_reason: 'thử' })], payments: [{ method: 'TM', amount: '500' }] }),
  CASH_INSUFFICIENT: () => ban({ payments: [{ method: 'TM', amount: '100000', tendered: '50000' }] }),
  SALE_WINDOW_CLOSED: async () => { await khung_(gio(2), gio(3)); const r = await ban(); await khung_('', ''); return r; },
  RETURN_EXPIRED: async () => {
    const s = await k.ok(ban()); await lui(s, 10);
    return k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, refund_method: 'TM', reason: 'Khách đổi ý', lines: [{ line_key: '1', qty: '1' }] });
  },
  QR_EXPIRED: async () => { const s = await choQr(); await lui(s, 1); return xacNhan(s, '100000'); },
  PAYMENT_MISMATCH: async () => xacNhan(await choQr(), '90000'),
  IDEMPOTENCY_MISMATCH: async () => { const khoa = `ma-loi-${k.RUN}`; await k.ok(ban({}, khoa)); return ban({ lines: [dong(AO, '2')], payments: [{ method: 'TM', amount: '200000' }] }, khoa); },
};

beforeAll(async () => {
  k = await khung('kiotml', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  Q = `ML${k.RUN}`; const kho = `KM${k.RUN}`;
  await k.quay(A, Q, kho, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, kho, '1000'); IT = await k.hang('ql', `IT${k.RUN}`, kho, '2'); CAM = await k.hang('ql', `CM${k.RUN}`, kho, '10');
  await pgq('UPDATE kiot_hang_ban SET khong_ban = true WHERE tenant_id = $1 AND item_id = $2', [A, CAM]);
  const r = await k.ok(k.goi('ql', 'POST', '/catalog/item', { code: `TR${k.RUN}`, name: 'Hàng chưa khai thuế', uom: 'Chai' })); TRAN = String(r.item_id ?? r.id);
  await k.ok(k.goi('ql', 'POST', '/kiot/gia', { item_id: TRAN, unit: 'Chai', kho: '', gia: '100000' }));
  await cai({ sell_on_credit: true });
});
afterAll(() => k?.dong());

describe('L3-MA-LOI mã lỗi của Open POS ở Kiot', () => {
  it('bảng đủ 24 mã của hợp đồng Open POS, mỗi mã hoặc có lời gọi hoặc có lý do, không mã nào ở cả hai bên', () => {
    expect([...Object.keys(BANG), ...Object.keys(KHONG_GOI)].sort()).toEqual([...OPEN_POS].sort());
    for (const ly of Object.values(KHONG_GOI)) expect(ly.length).toBeGreaterThan(20);
  });

  it.each(Object.entries(BANG).map(([pos, [http, ma, kiot]]) => ({ pos, http, ma, kiot })))('$pos ($http) ở Open POS → $ma ($kiot) ở Kiot', async ({ pos, ma, kiot }) => {
    const r = await GOI[pos as Ma](), e = r.json().error as Row;
    expect([r.statusCode, [e.code, e.details?.code]], r.body).toEqual([kiot, expect.arrayContaining([ma])]);
    expect(String(e.message).length).toBeGreaterThan(5);
  });

  it('gửi hai lần cùng lúc cùng khoá: cả hai nhận đúng một đơn, không lời gọi nào báo lỗi đang xử lý', async () => {
    const n = Number(await soDon()), khoa = `song-song-${k.RUN}`, hai = await Promise.all([ban({}, khoa), ban({}, khoa)]);
    expect(hai.map((r) => r.statusCode < 300), hai.map((r) => r.body).join('\n')).toEqual([true, true]);
    expect(hai[0]!.json().data.sale_no).toBe(hai[1]!.json().data.sale_no);
    expect(await soDon()).toBe(n + 1);
  });
});
