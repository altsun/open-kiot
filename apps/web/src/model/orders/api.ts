// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 09:09 PM Johnny Chu - Chu Hoàng Anh] MM-5 — số trên phiếu (printed_no).
// [2026-12-27 11:54 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — hợp đồng đọc đơn của quầy: kiot.sale.list (theo con trỏ), kiot.sale.get. Tiền là chuỗi thập phân.
import type { DebtPart, PaidLine } from '../debt/api';
import type { KeyedCall } from '../http';
import type { Receipt } from '../sale/api';

export interface OrderRow { sale_id: string; sale_no: string; /** Số trên phiếu khách cầm; khác sale_no khi bán lúc mất mạng. Máy chủ cũ không trả. */ printed_no?: string; business_date: string; quay: string; partner_name: string; total: string; payment_status: string; sale_status: string; accounting_status: string;
  partner_phone: string; payments: { method: string; amount: string }[]; paid_total: string; debt: string; offset: string; /** Phần QR chưa về. */ qr_waiting: string; items: string; created_at: string; created_by_name: string;
  /** Nợ còn lại sau các lần thu. */ debt_remaining: string; source_name: string; /** Mã bill Z, trống = không có. */ z_code: string; /** Số lần đã in bill. */ print_count?: number
  /** Phiếu kế toán lập (L2-BH10): chỉ xem, không cộng; mã khách trống = không bán tiếp được. */ ledger?: { partner_code: string } }
/** Bộ lọc trạng thái của máy chủ; bỏ trống = mọi đơn. */
export type OrderState = 'completed' | 'awaiting_payment' | 'cancelled';
export const ORDER_STATES: readonly OrderState[] = ['completed', 'awaiting_payment', 'cancelled'];
export const stateOf = (o: { sale_status: string }): OrderState => (o.sale_status === 'awaiting_payment' ? 'awaiting_payment' : o.sale_status === 'voided' ? 'cancelled' : 'completed')
/** Một chương trình ở một dòng: khoản giảm, hoặc dòng là quà của chương trình. */
export interface PromoUse { line_key: string; program_id: string; code: string; name: string; via_coupon: boolean; discount: string; gift: boolean }
/** Quà chương trình cho mà đơn tặng ít hơn. */
export interface GiftShort { program_id: string; code: string; name: string; sku: string; item_name: string; unit: string; entitled: string; given: string; reason: string }
export interface OrderDetail extends Receipt, DebtPart { payments: (Receipt['payments'][number] & PaidLine)[]; partner_code: string; partner_name: string; partner_phone: string; created_by: string; created_by_name: string; created_at: string; void_reason: string; source_name: string; promotions: PromoUse[]; gift_shortfalls?: GiftShort[]; /** Tổng các phiếu trả hàng của đơn. */ returned_total: string }
/** Đơn vừa huỷ; refund_due = phần đã thu bằng hình thức khác, phải trả lại khách. */
export type Cancelled = OrderDetail & { refund_due?: string }
/** Lọc theo dấu đã in bill; trống = mọi đơn. */
export type Printed = '' | 'yes' | 'no';
export interface OrderPage { rows: OrderRow[]; truncated: boolean; /** Số đơn của cả bộ lọc, kể cả phần chưa tải. */ total: number }

const READ = { timeoutMs: 10_000 };
const WRITE_MS = 20_000;
/** Lấy hết đơn trong khoảng ngày rồi lọc ngay trên máy, tối đa 25 trang × 200 (open-pos@104b3075:react/src/api/hooks/backoffice.ts useAllOrders). */
/** Bỏ trống ngày đầu = từ đơn cũ nhất; bỏ trống ngày cuối = tới hôm nay (mặc định của máy chủ). */
const EARLIEST = '2000-01-01';
export const PAGE = 200;
export const MAX_PAGES = 25;

/** Mã VietQR của đơn chờ chuyển khoản; `payload` là chuỗi để vẽ mã. */
export interface QrCode { sale_no: string; amount: string; content: string; payload: string; account: { bank_bin: string; bank_code: string; bank_name: string; account_number: string; account_holder: string }; expires_at: string | null; auto_check: boolean }
export interface QrCheck { state: 'off' | /** ngân hàng chưa trả lời kịp */ 'checking' | 'none' | 'mismatch' | 'match' | 'paid' | 'closed'; message: string; txn: { number: string; amount: string; time: string } | null }

export const ordersApi = (call: KeyedCall) => ({
  async list(quay: string, from: string, to: string, status: OrderState | '' = '', stopped: () => boolean = () => false, source = '', printed: Printed = ''): Promise<OrderPage> {
    const rows: OrderRow[] = [];
    let cursor: string | null = null, total = 0;
    for (let n = 0; n < MAX_PAGES && !stopped(); n++) {
      const r = (await call('kiot.sale.list', { quay, from: from || EARLIEST, ...(to ? { to } : {}), limit: PAGE, ...(status ? { status } : {}), ...(source ? { source } : {}), ...(printed ? { printed } : {}), ...(cursor ? { cursor } : {}) }, READ)) as { items: OrderRow[]; next_cursor: string | null; total: number };
      if (n === 0) total = r.total;
      rows.push(...r.items);
      cursor = r.next_cursor;
      if (!cursor) break;
    }
    return { rows, truncated: cursor !== null, total };
  },
  /** Mã đơn tới tay đủ số phiếu của đơn; không thấy ở quầy này ⇒ null. */
  find: async (quay: string, saleNo: string): Promise<string | null> => ((await call('kiot.sale.list', { quay, from: EARLIEST, q: saleNo, limit: 20 }, READ)) as { items: OrderRow[] }).items.find((r) => r.sale_no === saleNo)?.sale_id ?? null,
  detail: (saleId: string): Promise<OrderDetail> => call('kiot.sale.get', { sale_id: saleId }, READ),
  qrConfirm: (saleId: string, amount: string, note: string, key: string): Promise<OrderDetail> => call('kiot.sale.qr-confirm', { sale_id: saleId, amount, ...(note ? { note } : {}) }, { key, timeoutMs: WRITE_MS }),
  qrCode: (saleId: string): Promise<QrCode> => call('kiot.sale.qr-code', { sale_id: saleId }, READ),
  /** Hỏi ngân hàng; chỉ đọc. Thấy đúng tiền thì gọi qrCheck để ghi nhận. */
  qrStatus: (saleId: string): Promise<QrCheck> => call('kiot.sale.qr-status', { sale_id: saleId }, { timeoutMs: 12_000 }),
  qrCheck: (saleId: string, key: string): Promise<{ check: QrCheck; sale: OrderDetail | null }> => call('kiot.sale.qr-check', { sale_id: saleId }, { key, timeoutMs: WRITE_MS }),
  qrRenew: (saleId: string, key: string): Promise<OrderDetail> => call('kiot.sale.qr-renew', { sale_id: saleId }, { key, timeoutMs: WRITE_MS }),
  setNote: (saleId: string, note: string, key: string): Promise<{ note: string }> => call('kiot.sale.note-set', { sale_id: saleId, note }, { key, timeoutMs: WRITE_MS }),
  /** Dấu đã in: hỏng thì thôi, không làm phiền người đang in. */
  printed: (saleId: string, key: string): Promise<void> => call('kiot.sale.printed', { sale_id: saleId }, { key, timeoutMs: WRITE_MS }).then(() => undefined, () => undefined),
  moveToZ: (saleId: string, lineKey: string, key: string): Promise<OrderDetail> => call('kiot.sale.move-to-z', { sale_id: saleId, line_key: lineKey }, { key, timeoutMs: WRITE_MS }),
  cancel: (saleId: string, key: string): Promise<Cancelled> => call('kiot.sale.cancel', { sale_id: saleId }, { key, timeoutMs: WRITE_MS }),
});
export type OrdersApi = ReturnType<typeof ordersApi>;
