// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:33 PM Johnny Chu - Chu Hoàng Anh] L1-QR — chữ hộp chờ chuyển khoản và trạng thái đơn, tiếng Việt (gộp vào vùng kiot-sale; tiếng Anh ở qr-en.ts phải đủ khoá).
export const qrVi = {
  qr_title: 'Chuyển khoản đơn {no}', qr_part: 'Phần chuyển khoản {amount} / tổng đơn {total}.', qr_hint: 'Khách giữ nguyên nội dung chuyển khoản. Tiền về thì đơn tự chốt.',
  qr_amount: 'Số tiền', qr_content: 'Nội dung chuyển khoản', qr_waiting: 'Đang chờ tiền về… còn {time}', qr_expired: 'Mã đã hết hạn. Gia hạn, hoặc bấm Đã thanh toán nếu tiền đã về.',
 qr_paid: 'Đã thanh toán', qr_paid_hint: 'Chỉ bấm khi đã thấy tiền về tài khoản. Hệ thống ghi lại người bấm và thời điểm.',
  qr_note: 'Ghi chú xác nhận', qr_note_ph: 'Ví dụ: thấy giao dịch lúc 14:05', qr_not_yet: 'Thôi', qr_confirm: 'Xác nhận đã nhận tiền', qr_confirming: 'Đang xác nhận…', qr_renew: 'Gia hạn mã', qr_cancel: 'Huỷ đơn',
  qr_cancel_denied: 'Chỉ quản lý huỷ được đơn', qr_cancel_title: 'Huỷ đơn {no}?', qr_cancel_text: 'Hàng đang giữ cho đơn được trả về kho.', qr_cancel_refund: 'Hàng được trả về kho. Phải trả lại khách {amount} đã thu.',
  qr_left_open: 'Đơn {no} vẫn chờ chuyển khoản, mở lại ở màn Đơn hàng.', qr_cancelled: 'Đã huỷ đơn {no}, hàng đã về kho.', qr_cancelled_refund: 'Đã huỷ đơn {no}, hàng đã về kho. Trả lại khách {amount}.', qr_open: 'Mở lại QR',
  o_status_all: 'Mọi trạng thái', next_sale: 'Bán tiếp', next_sale_for: 'Bán tiếp cho {name}', next_sale_hint: 'Chọn khách này rồi quay lại màn bán hàng', next_none: 'Đơn khách lẻ, không có số để nạp',
  next_found: 'Đã chọn khách {no}.', next_new: 'Chưa có hồ sơ cho {no}, đang để tạm tên trên đơn.', next_unsure: 'Không tra được hồ sơ khách, đang dùng tạm SĐT và tên {no}.',
  next_busy: 'Hoá đơn đang mở còn chờ xác nhận nên chưa gắn được khách. Mở hoá đơn khác rồi chọn lại khách.', o_state: 'Trạng thái', o_items: 'Số món', o_staff: 'Nhân viên', o_unpaid: 'Nợ', o_qr_wait: 'Chờ chuyển khoản', o_void_reason: 'Lý do huỷ',
  'state.completed': 'Hoàn tất', 'state.awaiting_payment': 'Chờ QR', 'state.cancelled': 'Đã huỷ',
  'err.QR_EXPIRED': 'Đã qua ngày bán của đơn này', 'err.QR_EXPIRED.hint': 'Huỷ đơn rồi bán lại; tiền về sau thì cổng thanh toán báo.', 'err.SALE_VOIDED': 'Đơn đã huỷ', 'err.CANCEL_COMPLETED': 'Đơn đã thu tiền xong, không huỷ được', 'err.CANCEL_COMPLETED.hint': 'Khách trả hàng thì lập phiếu trả hàng.',
  qr_not_set: '(chưa khai tài khoản QR)', qr_off_pay: '{why}. Chọn hình thức khác hoặc vào "Cấu hình QR và bill bán hàng".',
  clock_slow: 'Giờ máy chủ chậm {n} phút so với giờ máy này: báo kỹ thuật chỉnh giờ (NTP). Hạn mã QR tính theo giờ máy chủ.',
  clock_fast: 'Giờ máy chủ nhanh {n} phút so với giờ máy này: báo kỹ thuật chỉnh giờ (NTP). Hạn mã QR tính theo giờ máy chủ.',
} as const;
