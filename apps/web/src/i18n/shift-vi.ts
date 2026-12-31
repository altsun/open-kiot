// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 09:09 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-3 — chốt ca khi còn đơn mất mạng chưa gửi.
// [2026-12-27 12:58 PM Johnny Chu - Chu Hoàng Anh] L1-CA — chữ màn ca, tiếng Việt (gộp vào vùng kiot-sale; tiếng Anh ở shift-en.ts phải đủ khoá).
export const shiftVi = {
  shift_screen: 'Ca bán', shift_open_title: 'Mở ca', shift_close_title: 'Chốt ca', shift_loading: 'Đang tải ca…', shift_failed: 'Không tải được thông tin ca',
  shift_open_hint: 'Quầy chưa mở ca. Đếm tiền có sẵn trong két rồi mở ca.', shift_opening: 'Tiền đầu ca', shift_open: 'Mở ca', shift_later: 'Để sau', shift_click: 'Bấm để mở hoặc chốt ca',
  shift_opened: 'Ca mở lúc {time}', shift_orders: 'Số đơn', shift_revenue: 'Doanh thu', shift_cash_sales: 'Tiền mặt bán', shift_refunds: 'Tiền mặt hoàn ({n} phiếu)', shift_debt: 'Ghi nợ ({n} đơn)', shift_expected: 'Két phải có',
  'err.SHIP_COLLECT_OFF': 'Cửa hàng chưa bật tiền ship thu hộ', 'err.SHIP_COLLECT_OFF.hint': 'Bỏ tiền ship khỏi đơn, hoặc nhờ quản lý bật ở Thiết lập.', 'err.SHIP_AMOUNT': 'Tiền ship không hợp lệ', 'err.SHIP_NOT_COLLECTED': 'Tiền ship phải thu ngay', 'err.SHIP_NOT_COLLECTED.hint': 'Thu bằng tiền mặt, chuyển khoản hoặc thẻ: không ghi nợ, không chờ QR, không dùng voucher.', 'err.EXCHANGE_NO_SHIP': 'Đổi hàng không thu tiền ship',
  shift_stock_excel: 'Excel tồn kho', shift_transfer: 'Chuyển tiền ({n} phiếu)', shift_ship: 'Trong đó tiền ship thu hộ', ship_collected: 'Tiền ship thu hộ',
  shift_no_order: 'Chưa có đơn trong ca.', shift_denom: 'Mệnh giá', shift_sheets: 'Số tờ', shift_sheets_of: 'Số tờ {denom}', shift_other: 'Tiền lẻ khác', shift_counted: 'Tiền mặt đếm được',
  shift_uncounted: 'Chưa đếm két', shift_match: 'Khớp két', shift_short: 'Thiếu {amount}', shift_over: 'Thừa {amount}', shift_bad: 'Có ô không đọc được, xem lại số tờ và tiền lẻ.',
  shift_must_count: 'Đếm tiền trong két theo mệnh giá (két trống thì ghi 0 ở Tiền lẻ khác).', shift_blocked: 'Còn {n} việc chưa xong trong ca:', shift_blocked_hint: 'Nên xử lý xong rồi mới chốt. Vẫn chốt thì ghi lý do bên dưới.',
  shift_unsure: 'Còn {n} đơn đã gửi mà chưa rõ kết quả (tổng {total}). Số liệu ca có thể thiếu các đơn đó: về màn Bán hàng bấm Gửi lại trước, vẫn chốt thì ghi lý do bên dưới.',
  shift_carry: 'Việc chuyển ca sau (không chặn chốt ca):', shift_held: 'Còn {n} hoá đơn đang giữ trên máy này (chưa thanh toán)', shift_note: 'Ghi chú', shift_reason: 'Lý do vẫn chốt (bắt buộc)', shift_need_reason: 'Còn việc dở trong ca: ghi lý do vẫn chốt.',
  shift_owed: 'Còn {n} đơn bán lúc mất mạng chưa gửi (tổng {total}).', shift_owed_hint: 'Số liệu ca chưa tính các đơn này, chốt bây giờ thì két dư đúng số tiền mặt của chúng. Gửi bù trước rồi mới chốt; vẫn chốt thì ghi lý do bên dưới. Không xoá dữ liệu trình duyệt, không đổi máy cho tới khi gửi xong.', shift_owed_send: 'Gửi bù ngay', shift_owed_reason: 'Còn đơn mất mạng chưa gửi: gửi bù trước, hoặc ghi lý do vẫn chốt (từ 3 ký tự).',
  'err.OFFLINE_PENDING_CHANGED': 'Số đơn mất mạng chưa gửi vừa thay đổi', 'err.OFFLINE_PENDING_CHANGED.hint': 'Xem lại số liệu ca rồi bấm chốt lần nữa.',
  shift_close: 'Chốt ca', shift_force: 'Vẫn chốt ca', shift_closed: 'Đã chốt ca lúc {time}.', shift_forced: 'Chốt khi còn việc dở: {note}', shift_noted: 'Ghi chú: {note}', shift_print: 'In phiếu chốt ca', shift_print_failed: 'Chưa in được phiếu chốt ca. Kiểm tra máy in rồi bấm in lại.', shift_new: 'Mở ca mới',
  'err.SHIFT_BLOCKED': 'Còn việc dở trong ca', 'err.SHIFT_BLOCKED.hint': 'Xử lý xong, hoặc ghi lý do rồi chốt.', 'err.CASH_COUNT_INVALID': 'Bảng đếm két có số không hợp lệ',
} as const;
