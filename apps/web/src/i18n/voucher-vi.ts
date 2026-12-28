// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:13 PM Johnny Chu - Chu Hoàng Anh] L1-VOUCHER — chữ voucher của khách, tiếng Việt (gộp vào vùng kiot-sale; tiếng Anh ở voucher-en.ts phải đủ khoá).
export const voucherVi = {
  vc_title: 'Voucher của khách', vc_code: 'Mã voucher', vc_code_ph: 'Nhập mã voucher', vc_use: 'Dùng', vc_use_of: 'Dùng voucher {code}', vc_remove: 'Bỏ', vc_drop: 'Bỏ voucher {code}',
  vc_full: 'Mỗi đơn dùng tối đa {n} mã.', vc_shop: 'cửa hàng', vc_brand: 'hãng', vc_until: 'HSD {date}', vc_percent: 'Giảm {n}%', vc_percent_max: 'Giảm {n}%, tối đa {max}đ',
  vc_line_shop: 'Voucher {code} ({name}): −{amount}', vc_line_brand: 'Voucher {code} ({name}) — hãng trả {amount}', vc_customer_pays: 'Khách phải trả',
  vc_paid: 'Voucher {code} ({name})', vc_next: 'Voucher lần mua sau {name}',
  'err.VOUCHER_NEED_CUSTOMER.hint': 'Chọn khách trước.', 'err.VOUCHER_NOT_OWNER.hint': 'Chọn đúng khách được phát voucher.', 'err.VOUCHER_NO_ROOM.hint': 'Bỏ bớt voucher.',
  pv_sheets: '× {n} tờ', pv_times: '{name} × {n} tờ', pv_one: 'Cần ít nhất 1 tờ {d}đ', pv_multiple: 'Phải là bội số của {d}đ — gần nhất: {near}đ',
  'err.VOUCHER_TYPE_UNKNOWN.hint': 'Đơn chưa được tạo. Mở lại hộp chia tiền để thấy loại voucher cửa hàng đang nhận.',
  'err.VOUCHER.hint': 'Đơn chưa được tạo. Bỏ voucher đó khỏi đơn rồi thanh toán lại.',
} as const;
