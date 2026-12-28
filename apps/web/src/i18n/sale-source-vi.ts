// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:59 AM Johnny Chu - Chu Hoàng Anh] L2-NGUON-MAN — chữ mục Nguồn bán ở Thiết lập và báo cáo dùng voucher, tiếng Việt.
export const saleSourceVi = {
  nb_title: 'Nguồn bán', nb_intro: 'Đơn đến từ đâu: gần shop, Zalo, sàn. Thu ngân chọn nguồn khi bán; danh sách đơn, báo cáo và khuyến mại lọc theo nguồn.', nb_new: 'Thêm nguồn bán', nb_edit: 'Sửa nguồn bán {name}', nb_edit_short: 'Sửa', nb_saved: 'Đã lưu nguồn bán {name}.',
  nb_code: 'Mã nguồn', nb_name: 'Tên nguồn', nb_kind: 'Loại kênh', 'nb_kind.online': 'Online', 'nb_kind.offline': 'Tại cửa hàng', nb_order: 'Thứ tự', nb_order_new: 'Thứ tự (trống = xếp cuối)', nb_state: 'Tình trạng', nb_on: 'Đang dùng', nb_off: 'Đã ngừng', nb_used: 'đã có đơn', nb_used_hint: 'Đơn đã bán giữ tên nguồn lúc bán, đổi tên ở đây không đổi đơn cũ.',
  nb_stop: 'Ngừng dùng', nb_stop_of: 'Ngừng dùng nguồn {name}', nb_resume: 'Dùng lại', nb_resume_of: 'Dùng lại nguồn {name}', nb_stopped: 'Đã ngừng dùng nguồn {name}.', nb_resumed: 'Đã dùng lại nguồn {name}.',
  'nb_bad.code': 'Mã nguồn: chữ không dấu, số, gạch dưới, tối đa 32 ký tự.', 'nb_bad.name': 'Nhập tên nguồn bán.', 'nb_bad.order': 'Thứ tự: số nguyên từ 0 tới 100.000.',
  vr_open: 'Báo cáo', vr_title: 'Báo cáo dùng voucher đợt {code}', vr_from: 'Bán từ ngày', vr_to: 'Bán đến ngày', vr_branch: 'Chi nhánh', vr_uses: 'Số mã đã dùng', vr_amount: 'Tiền đã giảm', vr_sales: 'Doanh số các đơn có voucher', vr_total: 'Cộng', vr_none: 'Chưa có đơn nào dùng voucher của đợt này trong khoảng ngày đã chọn.', vr_order: 'Ngày kết thúc trước ngày bắt đầu.', vr_note: 'Không tính đơn đã huỷ.',
} as const;
