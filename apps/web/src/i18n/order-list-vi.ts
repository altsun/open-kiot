// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:34 AM Johnny Chu - Chu Hoàng Anh] L2-DHQL — chữ thêm của màn Đơn hàng: nguồn bán, xuất Excel, nút hoá đơn của đơn (tiếng Anh ở order-list-en.ts phải đủ khoá).
export const orderListVi = {
  ol_source_all: 'Mọi nguồn bán', ol_export: 'Xuất Excel', ol_export_none: 'Không có đơn nào để xuất.', ol_export_failed: 'Không xuất được Excel.', ol_sheet: 'Đơn hàng', ol_sum: 'Tổng {n} đơn', ol_no_match: 'Không có đơn khớp bộ lọc cột.',
  'ol_tax.done': 'Đã lên thuế · {no}', 'ol_tax.cqt': 'Gửi lại CQT · {no}', 'ol_tax.running': 'Đang gửi hoá đơn', 'ol_tax.retry': 'Gửi lại hoá đơn', 'ol_tax.skipped': 'Không cần gửi thuế', 'ol_tax.send': 'Hoá đơn điện tử', ol_tax_view: 'Xem hoá đơn',
} as const;
