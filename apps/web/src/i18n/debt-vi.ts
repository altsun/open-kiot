// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:18 PM Johnny Chu - Chu Hoàng Anh] L2-MAN-TIEN — chữ của thu nợ đơn và sửa hình thức khoản đã thu, tiếng Việt (gộp vào vùng kiot-sale; tiếng Anh ở debt-en.ts phải đủ khoá).
export const debtVi = {
  dt_open: 'Thu nợ đơn này', dt_title: 'Thu nợ đơn {no}', dt_remaining: 'Còn nợ', dt_collected: 'Đã thu nợ', dt_history: 'Các lần thu nợ', dt_amount: 'Số tiền thu', dt_method: 'Hình thức thu', dt_ref: 'Mã giao dịch',
  dt_collect: 'Thu nợ', dt_again: 'Gửi lại', dt_pick: 'Chọn hình thức thanh toán.', dt_bad: 'Số tiền không đọc được.', dt_zero: 'Số tiền thu phải lớn hơn 0.', dt_over: 'Không thu quá số đơn còn nợ ({amount}).',
  dt_unsure: 'Chưa nhận được trả lời của máy chủ. Bấm Gửi lại: phiếu không ghi hai lần.', dt_expired: 'Lần gửi trước chưa rõ kết quả và đã quá lâu để gửi lại. Xem các khoản đã thu của đơn rồi hãy ghi tiếp.',
  fx_edit: 'Sửa', fx_open: 'Sửa hình thức {what}', fx_title: 'Sửa hình thức thanh toán', fx_total: 'Số đã thu', fx_hint: 'Đổi hình thức, hoặc thêm dòng để chia. Tổng phải đúng bằng số đã thu.', fx_method: 'Hình thức {n}', fx_amount: 'Số tiền {n}',
  fx_drop: 'Bỏ dòng {n}', fx_add: 'Thêm hình thức', fx_reason: 'Lý do', fx_save: 'Lưu', fx_bad: 'Mỗi dòng cần số tiền lớn hơn 0.', fx_same: 'Mỗi hình thức chỉ một dòng.', fx_left: 'Còn lệch {amount} so với số đã thu.', fx_log: 'Nhật ký sửa hình thức',
  shift_debt_cash: 'Thu nợ tiền mặt', shift_debt_methods: 'Thu nợ trong ca',
} as const;
