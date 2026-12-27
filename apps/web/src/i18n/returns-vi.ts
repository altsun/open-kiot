// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 01:50 PM Johnny Chu - Chu Hoàng Anh] L1-TRA — chữ màn hoàn hàng, tiếng Việt (gộp vào vùng kiot-sale; tiếng Anh ở returns-en.ts phải đủ khoá).
export const returnsVi = {
  returns: 'Hoàn hàng', return_more: 'Hoàn tiếp', return_find: 'Hoàn / đổi', return_loading: 'Đang tải phiếu hoàn…', return_failed: 'Không tải được danh sách phiếu hoàn', return_none: 'Không có phiếu hoàn nào trong khoảng lọc.',
  return_cut: 'Khoảng ngày có nhiều phiếu, mới tải {n} phiếu gần nhất. Thu hẹp khoảng ngày để xem đủ.', return_count: '{n} phiếu', return_no: 'Mã hoàn', return_sale: 'Đơn gốc', return_items: 'Số món', return_date: 'Ngày tạo', return_late_tag: 'quá hạn',
  return_title: 'Hoàn hàng đơn {no}', return_paid: 'tổng đơn {amount}', return_deadline: 'hạn đổi trả {date}', return_sold: 'Đã bán', return_before: 'Đã hoàn', return_now: 'Hoàn lần này', return_money: 'Tiền hoàn',
  return_qty_of: 'Hoàn {name}', return_out: 'Hết', return_gift_too: 'quà trả theo', return_by: 'Hoàn bằng', return_reason: 'Lý do', return_refund: 'Trả khách', return_submit: 'Xác nhận hoàn', return_sending: 'Đang gửi…', return_done: 'Đã hoàn {no}, trả khách',
  return_need_qty: 'Chọn số lượng cần hoàn.', return_need_reason: 'Nhập lý do hoàn.', return_need_approval: 'Quá hạn đổi trả: ghi lý do duyệt.', return_late: 'Quá hạn đổi trả, lý do duyệt', return_all_done: 'Đơn này đã hoàn hết hàng.',
  return_denied: 'Tài khoản này không lập được phiếu hoàn, nhờ quản lý.', return_late_denied: 'Đơn quá hạn đổi trả: nhờ người có quyền duyệt lập phiếu hoàn.', return_blocked_voided: 'Đơn đã huỷ, không hoàn hàng được.', return_blocked_awaiting_payment: 'Đơn còn chờ chuyển khoản, chưa hoàn hàng được.',
  'method.DOI_TRU': 'Đối trừ (đổi hàng)',
  'err.SALE_NOT_RETURNABLE': 'Đơn đã huỷ hoặc còn chờ tiền, không hoàn hàng được', 'err.RETURN_EXPIRED': 'Quá hạn đổi trả', 'err.RETURN_EXPIRED.hint': 'Nhờ người có quyền duyệt lập phiếu hoàn kèm lý do.', 'err.RETURN_APPROVAL_NOTE': 'Quá hạn đổi trả: ghi lý do duyệt',
  'err.RETURN_REASON': 'Nhập lý do hoàn', 'err.RETURN_EMPTY': 'Chọn số lượng cần hoàn', 'err.RETURN_QTY': 'Số lượng hoàn vượt số còn trả được', 'err.RETURN_QTY.hint': 'Đơn có thể vừa được hoàn ở máy khác: đóng hộp rồi mở lại.', 'err.RETURN_GIFT_REQUIRED': 'Trả hàng mua thì phải trả kèm quà tặng theo hàng đó',
} as const;
