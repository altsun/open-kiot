// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:35 PM Johnny Chu - Chu Hoàng Anh] L1-DIEM — chữ điểm thành viên, tiếng Việt (gộp vào vùng kiot-sale; tiếng Anh ở points-en.ts phải đủ khoá).
export const pointsVi = {
  pt_title: 'Điểm thành viên', pt_loading: 'Đang tải điểm thành viên…', pt_have: 'Có {points} {label}', pt_next: 'còn {points} lên {tier}', pt_expiring: '{points} {label} hết hạn ngày {date}',
  pt_earn: 'Đơn này tích +{points} {label}', pt_times: '×{n} hạng {tier}', pt_expect: 'Đơn này dự kiến tích +{points} {label}', pt_this: 'đơn này +{points}',
  pt_no_customer: 'Chưa chọn khách — chọn khách hàng (SĐT) để được cộng điểm và đổi quà.', pt_no_code: 'Khách chưa có mã — bấm "+ Thêm khách" để tạo khách thì xem được điểm và đổi quà.',
  pt_failed: 'Chưa tải được điểm của khách — số dư, hạng và voucher chưa hiện.',
  pt_redeem: 'Đổi điểm ({n} quà đủ điểm)', pt_redeem_title: 'Đổi điểm', pt_balance: '{name} có {points} {label} · còn lại sau khi đổi: {left}', pt_done: 'Xong', pt_voucher: 'Voucher dùng cho lần mua sau',
  pt_picked: 'Đổi: {names} (−{points} {label})', pt_drop: 'Bỏ quà đổi điểm', pt_gift_row: 'Quà đổi điểm', pt_use: 'Dùng', pt_in_use: 'Đang dùng', pt_use_of: 'Dùng voucher {code}', pt_min_order: 'đơn từ {amount}',
  blocked_redeem: 'Quà đổi điểm không còn hợp lệ, bỏ hoặc chọn lại',
  'err.POINTS_SHORT': 'Khách không đủ điểm để đổi', 'err.POINTS_SHORT.hint': 'Đơn chưa được tạo. Bỏ bớt quà đổi điểm rồi thanh toán lại.',
  'err.VOUCHER_USED': 'Voucher đã dùng', 'err.VOUCHER_USED.hint': 'Đơn chưa được tạo. Bỏ mã voucher rồi thanh toán lại.',
} as const;
