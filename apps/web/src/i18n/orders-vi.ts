// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 09:09 PM Johnny Chu - Chu Hoàng Anh] MM-5 — số trên phiếu khách cầm.
// [2026-12-27 11:55 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — chữ màn đơn hàng và bill, tiếng Việt (gộp vào vùng kiot-sale; tiếng Anh ở orders-en.ts phải đủ khoá).
export const ordersVi = {
  screens: 'Màn hình', print: 'In bill (P)', reprint: 'In lại bill', print_failed: 'Chưa in được bill của đơn {no}.', print_drop: 'Bỏ qua', bill_wait: 'Đang lấy bill…',
  o_loading: 'Đang tải danh sách đơn…', o_none: 'Không có đơn nào trong khoảng lọc.', o_failed: 'Không tải được danh sách đơn',
  o_cut: 'Khoảng ngày có {total} đơn, mới tải {n} đơn gần nhất. Thu hẹp khoảng ngày để lọc đủ.', o_refresh: 'Làm mới', o_sell_new: 'Bán đơn mới', o_refreshing: 'Đang tải…',
  o_code: 'Mã đơn', o_customer: 'Khách hàng', o_total: 'Tổng tiền', o_status: 'Thanh toán', o_date: 'Ngày bán', o_count: '{n} đơn',
  o_detail: 'Chi tiết đơn {no}', o_detail_loading: 'Chi tiết đơn', o_created: 'Ngày tạo', o_phone: 'SĐT', o_seller: 'Thu ngân', o_gift: 'Quà', o_paid: 'Đã thu', o_debt: 'Ghi nợ', o_offset: 'Đối trừ hàng trả', o_close: 'Đóng',
  o_printed_no: '(phiếu in {no})',
  o_not_found: 'Không tìm thấy đơn này',
  'pay.paid': 'Đã thu đủ', 'pay.partially_paid': 'Còn nợ một phần', 'pay.unpaid': 'Chưa thu',
} as const;
