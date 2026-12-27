// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:25 PM Johnny Chu - Chu Hoàng Anh] P5-MP — chữ màn Thiết lập, tiếng Việt.
export const settingsVi = {
  settings: 'Thiết lập', st_forbidden: 'Bạn không có quyền xem thiết lập', st_read_only: 'Bạn chỉ xem được. Người có quyền sửa cấu hình mới đổi được.',
  dc_title: 'Mã phiếu', dc_intro: 'Chọn cách đánh số phiếu bán và phiếu trả cho từng chi nhánh. Phiếu đã lập không đổi số.', dc_branch: 'Chi nhánh', dc_no_branch: 'Quầy chưa gắn chi nhánh', dc_style: 'Kiểu mã', dc_next_sale: 'Phiếu bán kế tiếp', dc_next_return: 'Phiếu trả kế tiếp', dc_by_year: '{series} theo năm', dc_edit: 'Đổi', dc_edit_title: 'Mã phiếu của {branch}', dc_save: 'Lưu',
  'dc_style.kiot': 'Theo năm', 'dc_style.bt': 'Theo cửa hàng', 'dc_style.htsoft': 'Nối tiếp phần mềm cũ',
  'dc_hint.kiot': 'Ví dụ HD-2026-0001', 'dc_hint.bt': 'Ví dụ 26001BT10000, phiếu trả 26001.B00001', 'dc_hint.htsoft': 'Ví dụ 26001AA20505, phiếu trả 26001.A00269',
  'dc_f.shop_code': 'Mã cửa hàng trong số phiếu', 'dc_f.last_sale': 'Số phiếu bán cuối cùng đã dùng', 'dc_f.last_return': 'Số phiếu trả cuối cùng đã dùng', dc_start_hint: 'Mã cửa hàng tối đa 5 chữ và số. Để trống hai ô số thì chạy tiếp số đang có. Phiếu kế tiếp là số bạn nhập cộng 1.',
  sw_title: 'Khung giờ bán', sw_intro: 'Ngoài khung giờ này quầy không ra được đơn bán và đơn đổi hàng. Trả hàng, thu nợ và nhận tiền chuyển khoản vẫn làm được.', 'sw_f.open': 'Giờ mở', 'sw_f.close': 'Giờ đóng', sw_all_day: 'Bán cả ngày', sw_custom: 'Đặt riêng', sw_default: 'Mặc định', sw_edit_title: 'Khung giờ bán của {branch}', sw_hint: 'Giờ dạng 06:30. Hai ô bằng nhau là bán cả ngày; để trống cả hai ô là về giờ mặc định.',
  mt_title: 'Đơn tối thiểu', mt_intro: 'Đơn có tổng thanh toán dưới mức này thì không ra được, để không có đơn 0đ gửi lên thuế. Khách trả bằng hàng đổi vẫn tính đủ tổng đơn.', mt_label: 'Tổng đơn tối thiểu (đồng)', mt_hint: 'Để 0 là tắt.', mt_saved: 'Đã lưu',
  si_title: 'Thông tin cửa hàng', si_intro: 'In ở đầu và cuối phiếu bán, phiếu chốt ca. Ô để trống thì không in.', si_scope: 'Áp dụng cho', si_all: 'Cả cửa hàng', si_registered: 'Tên cửa hàng đã đăng ký', si_inherit: 'Theo cả cửa hàng', si_preview: 'Đầu phiếu', si_saved: 'Đã lưu. Máy bán khác nhận thông tin mới sau khi tải lại trang.', si_bad_logo: 'Địa chỉ logo phải bắt đầu bằng https://',
  'si_f.name': 'Tên cửa hàng', 'si_f.phone': 'Số điện thoại', 'si_f.address': 'Địa chỉ', 'si_f.hours': 'Giờ mở cửa', 'si_f.website': 'Website hoặc Facebook', 'si_f.logo': 'Địa chỉ ảnh logo',
  'si_eg.name': 'Để trống thì dùng tên đã đăng ký', 'si_eg.phone': 'Ví dụ 19001234', 'si_eg.address': 'Ví dụ 1 phố Mẫu, Hà Nội', 'si_eg.hours': 'Ví dụ 7h - 21h30', 'si_eg.website': 'Ví dụ cuahang.vn', 'si_eg.logo': 'https://…',
} as const;
