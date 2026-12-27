// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:10 AM Johnny Chu - Chu Hoàng Anh] L1-SO-LE — chữ bán số lẻ, tiếng Việt.
export const decimalVi = {
  dq_title: 'Bán số lẻ', dq_intro: 'Khi bật, ĐVT được đánh dấu bên dưới bán được số lẻ tới 3 chữ số, ví dụ 0,325 Kg. ĐVT khác vẫn chỉ bán theo số nguyên. Đơn đã lập không đổi.',
  dq_off: 'Tắt, chỉ bán theo số nguyên', dq_on: 'Bật cho các ĐVT được đánh dấu', dq_saved_on: 'Đã bật bán số lẻ', dq_saved_off: 'Đã tắt bán số lẻ',
  dq_units: 'ĐVT được bán số lẻ', dq_find: 'Tìm theo mã hoặc tên hàng', dq_marked: '{n} ĐVT đang được đánh dấu. Tìm hàng để đánh dấu thêm.', dq_found: '{n} ĐVT tìm thấy', dq_ratio: 'Quy đổi', dq_allow: 'Bán số lẻ',
  dq_allow_of: 'Bán số lẻ {name}, {unit}', dq_marked_one: '{name}: {unit} được bán số lẻ', dq_unmarked: '{name}: {unit} chỉ bán theo số nguyên', dq_none: 'Chưa có ĐVT nào.', dq_page: 'Trang {page}/{pages}',
  unit_rounded: 'Đổi sang {unit}: số lượng {from} → {to}', gift_qty_decimal: 'Số lượng phải lớn hơn 0, tối đa 3 chữ số lẻ.',
} as const;
