// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 02:58 PM Johnny Chu - Chu Hoàng Anh] L1-DOI — chữ đổi hàng, tiếng Việt (gộp vào vùng kiot-sale; tiếng Anh ở exchange-en.ts phải đủ khoá).
export const exchangeVi = {
  exchange: 'Đổi hàng',
  exchange_tag: 'Đổi trả',
  exchange_for: 'Đang đổi hàng cho phiếu {no} · trừ {amount}',
  exchange_drop: 'Bỏ phần hoàn',
  exchange_drop_title: 'Bỏ phần hoàn, quay lại bán hàng bình thường',
  exchange_started: 'Đổi hàng: chọn hàng mới; tiền hàng trả {amount}đ được trừ khi thanh toán.',
  exchange_full: 'Đã đủ 10 hoá đơn nên chưa mở được hoá đơn đổi cho {no}. Đóng bớt rồi bấm Đổi hàng lại.',
  exchange_no_qr: 'Đổi hàng: thanh toán phần chênh bằng tiền mặt hoặc nhiều hình thức.',
  exchange_back: 'Phiếu hoàn {no}',
  exchange_approved: 'Đổi theo yêu cầu đã duyệt.', exchange_redo: 'Bấm Bỏ phần hoàn, mở lại Hoàn hàng của đơn gốc rồi làm lại.',
  exchange_new: 'Hàng bán mới',
  exchange_due: 'Khách phải trả',
  exchange_low: 'Hàng bán mới chưa đủ bù phiếu hoàn. Chọn thêm hàng cho đủ, hoặc bấm "Bỏ phần hoàn".',
  blocked_exchange_low: 'Đổi hàng phải bằng hoặc cao hơn giá trị hàng trả.',
  exchange_need_qty: 'Chọn hàng khách trả.',
  exchange_need_reason: 'Nhập lý do đổi.',
  exchange_done: 'Đổi hàng: phiếu hoàn {no}, trừ',
  'err.EXCHANGE_LOWER': 'Đổi hàng phải bằng hoặc cao hơn giá trị hàng trả',
  'err.EXCHANGE_LOWER.hint': 'Chọn thêm hàng cho đủ, hoặc bấm "Bỏ phần hoàn".',
  'err.EXCHANGE_NO_QR': 'Đổi hàng: thanh toán phần chênh bằng tiền mặt hoặc nhiều hình thức',
  'err.EXCHANGE_NO_QR_WAIT': 'Đổi hàng: phần chuyển khoản phải thu xong mới lập đơn',
  'err.EXCHANGE_CUSTOMER': 'Đơn đổi phải giữ khách của đơn gốc',
} as const;
