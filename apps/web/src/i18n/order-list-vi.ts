// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:34 AM Johnny Chu - Chu Hoàng Anh] L2-DHQL — chữ thêm của màn Đơn hàng: nguồn bán, xuất Excel, nút hoá đơn của đơn (tiếng Anh ở order-list-en.ts phải đủ khoá).
export const orderListVi = {
  ol_source_all: 'Mọi nguồn bán', ol_export: 'Xuất Excel', ol_export_none: 'Không có đơn nào để xuất.', ol_export_failed: 'Không xuất được Excel.', ol_sheet: 'Đơn hàng', ol_sum: 'Tổng {n} đơn', ol_no_match: 'Không có đơn khớp bộ lọc cột.',
  'ol_kt.source': 'Kế toán', 'ol_kt.title': 'Phiếu kế toán {no}', 'ol_kt.count': '{orders} · {n} phiếu kế toán (không cộng)', 'ol_kt.not_summed': 'Phiếu kế toán lập không cộng vào tổng: không phải tiền quầy thu', 'ol_kt.gone': 'Không còn phiếu này. Có thể kế toán đã bỏ duyệt.',
  'ol_kt.view_only': 'Phiếu bán kế toán lập — chỉ xem ở quầy, không tính vào ca / két / báo cáo máy bán. Trả hàng, sửa, huỷ làm ở phần mềm kế toán (BH10 / BH11).',
  'ol_kt.unreachable': 'Chưa đọc được phiếu kế toán mới; đơn của quầy vẫn đủ.', 'ol_kt.permission': 'Khoá nối Kế toán chưa có quyền xem phiếu bán nên thiếu phiếu kế toán lập.', 'ol_kt.missing': 'Kế toán chưa bật phân hệ Phiếu bán nên không có phiếu kế toán lập.', 'ol_kt.bad_rows': 'Có phiếu kế toán không đọc được nên danh sách có thể thiếu.',
  'ol_kt.cut': 'Quá nhiều phiếu kế toán, mới hiện 2.000 phiếu mới nhất. Thu hẹp khoảng ngày.', 'ol_kt.covered': 'Phiếu kế toán lập chỉ có từ ngày {from}.',
  ol_printed: 'In bill', 'ol_printed.all': 'Mọi đơn', 'ol_printed.yes': 'Đã in', 'ol_printed.no': 'Chưa in', 'ol_printed.times': 'Đã in {n} lần', ol_note_add: 'Thêm ghi chú', ol_note_edit: 'Sửa ghi chú', ol_note_save: 'Lưu ghi chú', ol_note_cancel: 'Bỏ sửa',
  ol_debt_qr: 'QR phần còn nợ', ol_debt_qr_title: 'QR phần còn nợ · {no}', ol_debt_qr_hint: 'Mã này chưa ghi khoản thu nào. Nhận được tiền thì bấm Thu nợ và chọn Chuyển khoản.',
  ot_skipped: 'Không cần gửi thuế', ot_view: 'Xem hoá đơn',
} as const;
