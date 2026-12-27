// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:29 PM Johnny Chu - Chu Hoàng Anh] L2-QR-CH — chữ của màn Cấu hình QR, tiếng Việt (gộp vào vùng kiot-sale).
export const qrConfigVi = {
  qc_title: 'Cấu hình QR', qc_views: 'Chọn màn cấu hình QR', qc_mine: 'Cửa hàng này', qc_all: 'QR các cửa hàng', qc_denied: 'Tài khoản này không xem được bảng tổng hợp', qc_loading: 'Đang tải cấu hình QR…',
  qc_failed: 'Không tải được cấu hình QR', qc_sent: 'Đã gửi. Bộ phận triển khai sẽ xem và phản hồi.', qc_missing: 'Còn thiếu: {what}.', qc_tick: 'Vui lòng tích vào ô cam kết các thông tin trên là đúng.',
  qc_still: 'Cửa hàng còn thiếu:', qc_by: '{who} gửi lúc {when}. Cần đổi thì sửa rồi bấm Gửi lại.', qc_admin_note: 'Phản hồi của quản trị', 'qc_shop.pending': 'Đã gửi đủ thông tin, đang chờ duyệt',
  'qc_shop.approved': 'Đã được đồng ý', 'qc_shop.rejected': 'Cần gửi lại', 'qc_need.qr_image': 'ảnh mã QR', 'qc_need.bill_image': 'ảnh phiếu bán hàng', 'qc_need.submitter_name': 'họ tên người điền',
  'qc_need.contact_phone': 'số điện thoại người điền', 'qc_need.submitter_role': 'chức vụ tại cửa hàng', 'qc_label.qr_image': 'Ảnh mã QR', 'qc_label.bill_image': 'Ảnh phiếu bán hàng', 'qc_ph.qr_image': 'Mã QR khách quét',
  'qc_ph.bill_image': 'Phiếu in ở quầy', qc_new: 'Ảnh mới', qc_have: 'Đã có', qc_none: 'Chưa có', qc_choose: 'Chọn ảnh', qc_change: 'Chọn ảnh khác', qc_image_failed: 'Không tải được ảnh', qc_image_loading: 'Đang tải ảnh…',
  qc_who: 'Người điền thông tin', qc_who_hint: 'Để bộ phận triển khai gọi lại khi thông tin có vấn đề.', qc_bill: 'Thông tin trên phiếu và tài khoản ngân hàng',
  qc_bill_hint: 'Không bắt buộc: không biết thì để trống, bộ phận triển khai đọc từ ảnh.', 'qc_f.submitter_name': 'Họ và tên', 'qc_f.contact_phone': 'Số điện thoại / Zalo', 'qc_f.submitter_role': 'Chức vụ tại cửa hàng',
  'qc_f.bill_shop_name': 'Tên cửa hàng in trên phiếu', 'qc_f.bill_phone': 'SĐT in trên phiếu', 'qc_f.bill_address': 'Địa chỉ in trên phiếu', 'qc_f.bank_bin': 'Ngân hàng', 'qc_f.account_number': 'Số tài khoản',
  'qc_f.account_holder': 'Tên chủ tài khoản', 'qc_f.shop_note': 'Ghi chú', qc_bank_none: '— Chọn ngân hàng —', 'qc_role.lead': 'Cửa hàng trưởng', 'qc_role.manager': 'Quản lý cửa hàng', 'qc_role.seller': 'Nhân viên bán hàng',
  'qc_role.cashier': 'Thu ngân', 'qc_role.owner': 'Chủ cửa hàng', qc_note: 'Ghi chú / mong muốn của cửa hàng', qc_optional: 'Không bắt buộc.', qc_note_ph: 'Cửa hàng có góp ý, thắc mắc hay mong muốn gì thì viết ở đây…',
  qc_confirm: 'Tôi xác nhận các thông tin và hình ảnh trên là đúng của cửa hàng, mã QR gửi lên đúng là mã khách đang quét tại quầy.', qc_send: 'Gửi thông tin', qc_resend: 'Gửi lại', qc_sending: 'Đang gửi…',
  qc_all_failed: 'Không tải được bảng tổng hợp', qc_filter: 'Lọc theo tình trạng', qc_progress: '{n}% cửa hàng đã gửi đủ hai ảnh', qc_find: 'Tìm cửa hàng', qc_find_ph: 'Mã, tên, số tài khoản, người gửi, SĐT',
  qc_excel: 'Xuất Excel', qc_count: '{n} cửa hàng', qc_nothing: 'Không có cửa hàng nào khớp', qc_never: 'Cửa hàng chưa gửi gì', 'qc_g.all': 'Tất cả', 'qc_g.full': 'Đủ QR và phiếu', 'qc_g.no_qr': 'Thiếu ảnh QR',
  'qc_g.no_bill': 'Thiếu ảnh phiếu', 'qc_g.missing': 'Chưa gửi', 'qc_g.approved': 'Đã đồng ý', 'qc_c.branch': 'Cửa hàng', 'qc_c.images': 'Ảnh', 'qc_c.bill': 'Trên phiếu', 'qc_c.account': 'Tài khoản', 'qc_c.sender': 'Người gửi',
  'qc_c.note': 'Ghi chú của cửa hàng', 'qc_c.review': 'Duyệt', 'qc_s.none': 'Chưa gửi', 'qc_s.no_qr': 'Thiếu ảnh QR', 'qc_s.no_bill': 'Thiếu ảnh phiếu', 'qc_s.approved': 'Đã đồng ý', 'qc_s.rejected': 'Yêu cầu gửi lại',
  'qc_s.pending': 'Chờ duyệt', 'qc_view.qr_image': 'Xem ảnh QR', 'qc_view.bill_image': 'Xem ảnh phiếu', 'qc_no.qr_image': 'Thiếu ảnh QR', 'qc_no.bill_image': 'Thiếu ảnh phiếu', qc_copy: 'Bấm để chép số tài khoản',
  qc_copied: 'Đã chép!', qc_sent_at: '{when} · lần {n}', qc_read: 'Bấm để đọc trọn ghi chú', qc_note_of: 'Ghi chú của {shop}', qc_admin_note_of: 'Ghi chú quản trị cho {shop}',
  qc_note_required: 'Ghi lý do để cửa hàng biết cần gửi lại gì.', qc_approve: 'Đồng ý', qc_reject: 'Yêu cầu gửi lại',
} as const;
