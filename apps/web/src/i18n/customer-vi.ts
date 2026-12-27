// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:22 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH-QUAY — chữ hộp Thêm khách / Sửa khách và các nút tra cứu ở khối khách, tiếng Việt. Câu theo open-pos@104b3075:react/src/features/{customer/AddCustomerDialog,customer/EditCustomerDialog,sale/parts/SaleCustomerBlock}.tsx.
export const customerVi = {
  cf_add: 'Thêm khách', cf_found: 'Khách đã có', cf_edit: 'Sửa khách', cf_phone: 'Số điện thoại *', cf_name: 'Tên khách *', cf_email: 'Email', cf_address: 'Địa chỉ', cf_tax_code: 'Mã số thuế', cf_tax_ph: 'Nếu khách lấy hoá đơn công ty',
  cf_add_hint: 'Khách vào danh sách ngay, không cần đơn. SĐT đã có khách thì hộp hiện thông tin khách đó.', cf_found_edit: 'SĐT {phone} đã có khách. Sửa thông tin nếu cần rồi lưu; SĐT không đổi được.',
  cf_found_view: 'SĐT {phone} đã có khách. Cửa hàng chưa bật sửa thông tin khách tại máy bán nên chỉ xem được.', cf_edit_hint: 'SĐT {phone} không đổi được. Ô để trống thì giữ thông tin cũ.',
  cf_save: 'Lưu khách', cf_save_pick: 'Lưu và chọn', cf_pick: 'Chọn khách này', cf_pick_only: 'Chọn, không sửa', cf_saving: 'Đang lưu…',
  cf_bad_name: 'Nhập tên khách', cf_bad_name_long: 'Tên khách dài quá 200 ký tự', cf_bad_phone: 'SĐT phải có 10 số, bắt đầu bằng 0', cf_bad_address: 'Địa chỉ dài quá 500 ký tự', cf_bad_email: 'Email chưa đúng dạng',
  cf_bad_tax: 'Mã số thuế phải có 10 số, 12 số nếu là căn cước công dân, hoặc 13 số nếu là chi nhánh',
  cb_add: '+ Thêm khách', cb_add_hint: 'Thêm khách mới ngay, không cần đơn bán', cb_today: 'Khách mua hôm nay', cb_shop: 'Lịch sử khách tại shop', cb_shop_of: 'Lịch sử mua của khách đang chọn', cb_shop_all: 'Mở danh sách khách hàng',
  cb_owes: 'Đang nợ {amount} · Thu nợ', cb_owes_hint: 'Khách đang nợ: mở lịch sử khách, thu nợ từng đơn', cb_tax: 'MST', cb_edit: 'Sửa', cb_edit_name: 'Sửa tên', cb_edit_address: 'Sửa địa chỉ', cb_edit_tax: 'Sửa MST', cb_edit_email: 'Sửa email', cb_edit_hint: 'Sửa thông tin khách (không đổi SĐT)',
  cb_edit_off: 'Cửa hàng chưa bật sửa thông tin khách tại máy bán', cb_edit_new: 'Khách mới: lưu cùng đơn này rồi mới sửa được', cb_added: 'Đã thêm khách {name} ({phone})', cb_existed: 'Khách đã có: {name} ({phone})', cb_edited: 'Đã lưu khách {name} ({phone})',
  cf_birthday: 'Ngày sinh', cf_need: 'cần cho khuyến mãi',
};
