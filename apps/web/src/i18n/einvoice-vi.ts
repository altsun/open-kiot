// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:29 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MAN — chữ màn Gửi thuế, tiếng Việt (gộp vào vùng kiot-sale; tiếng Anh ở einvoice-en.ts phải đủ khoá).
export const einvoiceVi = {
  einvoices: 'Gửi thuế', ei_loading: 'Đang tải hoá đơn…', ei_failed: 'Không tải được danh sách gửi thuế', ei_none: 'Không có đơn nào trong bộ lọc.', ei_today: 'Hôm nay', ei_excel: 'Xuất Excel',
  ei_kind: 'Loại chứng từ', ei_kind_sale: 'Hoá đơn bán', ei_doc: 'Mã chứng từ', ei_time: 'Thời gian', ei_status: 'Trạng thái', ei_no: 'Số hoá đơn', ei_buyer: 'Người mua', ei_tax_code: 'Mã số thuế', ei_note: 'Lỗi / ghi chú',
  'ei_group.sent': 'Đã gửi {n}', 'ei_group.pending': 'Chưa gửi {n}', 'ei_group.failed': 'Lỗi {n}', 'ei_group.skipped': 'Không cần gửi {n}',
  'ei_state.none': 'Chưa gửi', 'ei_state.queued': 'Đang xử lý', 'ei_state.issued': 'Đã phát hành', 'ei_state.done': 'Thành công', 'ei_state.issue_error': 'Lỗi phát hành', 'ei_state.cqt_error': 'Lỗi gửi thuế', 'ei_state.skipped': 'Không cần gửi', 'ei_state.accounting': 'Chờ kế toán',
  'ei_issuer.none': 'Cửa hàng chưa bật hoá đơn điện tử', 'ei_issuer.kiot': 'Kiot phát hành hoá đơn', 'ei_issuer.accounting': 'Kế toán phát hành hoá đơn', ei_issuer_label: 'Nơi phát hành', ei_issuer_change: 'Đổi', ei_issuer_reason: 'Lý do đổi', ei_issuer_save: 'Lưu',
  ei_accounting: 'Hoá đơn do Kế toán phát hành', ei_accounting_hint: 'Theo dõi việc gửi thuế ở Open Kế toán. Kiot chỉ lưu người mua theo từng đơn.',
  ei_title: 'Hoá đơn của đơn {no}', ei_issue: 'Gửi thuế', ei_save_buyer: 'Lưu người mua', ei_retry: 'Gửi lại', ei_retry_tax: 'Gửi lại cơ quan thuế', ei_running: 'Đang gửi. Đóng hộp này việc gửi vẫn chạy tiếp.',
  ei_after_title: 'Khách xuất hoá đơn, đơn {no}', ei_send_print: 'Gửi thuế & in bill', ei_save_print: 'Lưu người mua & in bill', ei_print_close: 'In bill & đóng', ei_after_wait: 'Đang chờ máy chủ…', ei_after_fail: 'Chưa gửi thuế được do lỗi kỹ thuật. Có thể in bill, đóng hộp rồi gửi lại ở màn Gửi thuế.',
  ei_simulated: 'Nhà cung cấp giả lập: số hoá đơn không có giá trị thật.', ei_no_date: 'Số {no}, ngày {date}',
  'ei_f.tax_code': 'Mã số thuế / căn cước', 'ei_f.name': 'Tên người mua', 'ei_f.company': 'Tên công ty', 'ei_f.address': 'Địa chỉ', 'ei_f.phone': 'Số điện thoại', 'ei_f.email': 'Email',
  'ei_state.waiting': 'Chờ hoá đơn gốc', 'ei_state.no_original': 'Đơn gốc chưa xuất hoá đơn', 'ei_state.not_required': 'Không cần điều chỉnh',
  ei_kind_adjust: 'Điều chỉnh hoàn', 'ei_adjust_open.view': 'Xem chi tiết', 'ei_adjust_open.retry': 'Kiểm tra và gửi lại', 'ei_adjust_open.original': 'Kiểm tra hoá đơn gốc', 'ei_adjust_open.preview': 'Xem trước',
  ei_adjust_title: 'Hoá đơn điều chỉnh của phiếu trả {no}', ei_adjust_send: 'Gửi hoá đơn điều chỉnh', ei_adjust_retry: 'Gửi lại', ei_adjust_original: 'Mở hoá đơn gốc', ei_adjust_for: 'Điều chỉnh giảm cho hoá đơn số {no}, ngày {date} của đơn {sale}', ei_adjust_reason: 'Lý do: {reason}', ei_adjust_buyer: 'Người mua: {name}', ei_adjust_tax_code: 'mã số thuế {code}',
  'ei_adjust_hint.waiting': 'Hoá đơn gốc chưa được cơ quan thuế nhận. Xử lý xong hoá đơn gốc rồi mới gửi điều chỉnh.', 'ei_adjust_hint.no_original': 'Đơn gốc chưa xuất hoá đơn nên không có gì để điều chỉnh.', 'ei_adjust_hint.not_required': 'Hàng trả không có trên hoá đơn gốc nên không cần điều chỉnh.',
  ei_fix: 'Xử lý số hoá đơn', ei_fix_lookup: 'Tra số theo mã giao dịch', ei_fix_attach: 'Gắn số đã lập', ei_fix_amend: 'Sửa số hoặc ngày', ei_fix_save: 'Lưu thay đổi', ei_fix_no: 'Số hoá đơn', ei_fix_date: 'Ngày hoá đơn', ei_fix_reason: 'Lý do sửa',
  ei_fix_attach_hint: 'Dùng khi hoá đơn đã được lập trên trang của nhà cung cấp. Kiot tra số này, có thật mới gắn vào đơn và không gửi lại hoá đơn.', ei_fix_attach_do: 'Tra và gắn số',
  ei_fix_amend_hint: 'Dùng khi Kế toán đã lập hoá đơn thay thế. Ô để trống thì giữ nguyên. Ngày bán của đơn không đổi.',
  ei_err_no_used: 'Số hoá đơn này đã gắn với đơn khác', 'ei_outcome.lookup': 'tra số', 'ei_outcome.attach': 'gắn số', 'ei_outcome.amend': 'sửa số, ngày',
  ei_send: 'Gửi', ei_send_line: 'Gửi thuế {name}', ei_unit_price: 'Đơn giá chưa thuế', ei_net: 'Chưa thuế', ei_vat: 'Thuế', ei_totals: 'Chưa thuế {net}, thuế {tax}, tổng', ei_no_line: 'Không còn dòng nào gửi thuế: đơn sẽ được ghi là không cần gửi.',
  'ei_lock.paid': 'Dòng đã thu tiền luôn lên hoá đơn', 'ei_lock.z': 'Hàng không gửi thuế', 'ei_lock.under24': 'Quà của hàng dưới 24 tháng', 'ei_lock.under24_order': 'Quà của đơn có hàng dưới 24 tháng',
  ei_all_z: 'Toàn hàng không gửi thuế', ei_has_z: 'Có hàng tách bill Z', ei_z_split: 'Hàng không gửi thuế tách ở bill {z}.',
  ei_err_network: 'Chưa liên lạc được nhà cung cấp hoá đơn', ei_err_original: 'Cơ quan thuế chưa chấp nhận hoá đơn gốc', ei_err_not_found: 'Nhà cung cấp không tìm thấy hoá đơn', ei_err_rate: 'Thuế suất không hợp lệ', ei_err_buyer: 'Thông tin người mua hoặc mã số thuế chưa đúng: sửa rồi gửi lại',
  ei_log: 'Nhật ký', ei_log_auto: 'tự động', 'ei_step.request': 'Lệnh', 'ei_step.lookup': 'Tra lại', 'ei_step.issue': 'Phát hành', 'ei_step.cqt': 'Gửi thuế',
  'ei_outcome.queued': 'đưa vào hàng chờ', 'ei_outcome.skipped': 'không cần gửi', 'ei_outcome.accounting': 'giao Kế toán', 'ei_outcome.retry': 'gửi lại', 'ei_outcome.issued': 'có số', 'ei_outcome.tax_accepted': 'thuế đã nhận', 'ei_outcome.rejected': 'bị từ chối', 'ei_outcome.unknown': 'chưa rõ kết quả', 'ei_outcome.stopped': 'dừng',
} as const;
