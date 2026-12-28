// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:36 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER-GIAY-MAN — chữ mục Voucher giấy ở Thiết lập, tiếng Việt.
export const paperAdminVi = {
  vg_title: 'Voucher giấy', vg_intro: 'Loại voucher giấy có mệnh giá mà quầy nhận khi thu tiền. Có loại đang nhận thì hộp chia tiền hiện thêm dòng đó, thu theo số tờ.', vg_new: 'Thêm loại', vg_none: 'Chưa khai loại nào: quầy chưa nhận voucher giấy.',
  vg_code: 'Mã loại', vg_name: 'Tên trên bill', vg_value: 'Mệnh giá một tờ', vg_method: 'Mã hình thức thanh toán ở Kế toán (trống = VOUCHER)', vg_method_short: 'Hình thức ở Kế toán', vg_branch: 'Chi nhánh nhận (trống = mọi chi nhánh)', vg_branch_short: 'Chi nhánh', vg_all: 'Mọi chi nhánh',
  vg_state: 'Tình trạng', vg_on: 'Đang nhận', vg_off: 'Ngừng nhận', vg_stop: 'Ngừng nhận', vg_stop_of: 'Ngừng nhận {name}', vg_resume: 'Nhận lại', vg_resume_of: 'Nhận lại {name}', vg_edit: 'Sửa loại {name}',
  vg_saved: 'Đã lưu {name}.', vg_stopped: 'Đã ngừng nhận {name}. Đơn đã bán giữ nguyên.', vg_resumed: 'Đã nhận lại {name}.',
  'vg_bad.code': 'Mã loại: chữ không dấu, số, dấu - _, tối đa 20 ký tự.', 'vg_bad.name': 'Nhập tên trên bill.', 'vg_bad.value': 'Mệnh giá phải là số đồng nguyên lớn hơn 0.', 'vg_bad.method': 'Mã hình thức: chữ không dấu, số, dấu - _.', 'vg_bad.branch': 'Mã chi nhánh như ở Quầy bán, hoặc để trống.',
};
