// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:44 PM Johnny Chu - Chu Hoàng Anh] L1-KIEM-GIO — chữ hộp kiểm giỏ, tiếng Việt.
export const verifyVi = {
  kt_stop: 'Có hàng không bán được', kt_changed: 'Giỏ vừa được cập nhật theo tồn & giá mới nhất',
  kt_stop_hint: 'Bỏ các dòng dưới đây rồi thanh toán lại.', kt_changed_hint: 'Kiểm tra lại rồi bấm thanh toán (F7 / F8 / F9) lần nữa.',
  kt_drop: 'Bỏ các dòng không bán được', kt_ok: 'Đã hiểu',
  blocked_verifying: 'Đang kiểm tồn và giá…', kt_unchecked: 'Không kiểm được tồn & giá mới nhất. Vẫn cho thanh toán; máy chủ kiểm lại khi chốt đơn.',
  kt_unit_gone: 'ĐVT "{from}" không còn trong bảng giá → chuyển sang {qty} "{to}"',
  kt_unit_down: 'Tồn còn {stock} → không đủ 1 "{from}", chuyển sang "{to}"',
  kt_whole: 'Số lượng {from} → {to} {unit} (ĐVT này chỉ bán theo số nguyên)',
  kt_qty_down: 'Số lượng {from} → {to} {unit} (tồn chỉ còn {stock})',
  kt_price: 'Đơn giá {from} → {to} / {unit}', kt_tax: 'Thuế suất {from} → {to}',
  kt_gone: 'Hàng đã ngừng bán', kt_no_tax: 'Mã này CHƯA khai thuế suất, không ra đơn được', kt_no_price: 'ĐVT "{unit}" chưa có giá ở cửa hàng, báo kế toán khai giá',
  kt_out: 'Hết hàng', kt_held_tabs: 'Tồn còn {stock}, đang bị hoá đơn khác giữ hết {held}',
  kt_held_same: 'Tồn còn {stock}, nhưng hoá đơn này đang đặt tổng cộng {need}: bỏ bớt dòng trùng', kt_short: 'Tồn còn {stock}, không đủ 1 "{unit}"',
} as const;
