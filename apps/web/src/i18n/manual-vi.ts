// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:13 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH — chữ khối khách, ghi nợ, giảm tay, quà tay; tiếng Việt (gộp vào vùng kiot-sale; tiếng Anh ở manual-en.ts phải đủ khoá).
export const manualVi = {
  customer_label: 'Khách hàng', customer_ph: 'Gõ tên hoặc SĐT khách hàng... (F4)', customer_drop: 'Bỏ chọn khách (về khách lẻ)', customer_wipe: 'Xóa tìm kiếm', customers_found: 'Khách tìm được',
  customer_none: 'Không tìm thấy khách phù hợp.', customer_new: '+ Tạo khách', customer_need_phone: 'Gõ đủ số điện thoại (10 số) để tạo khách', customer_new_name: 'SĐT {phone} chưa có khách, tên khách mới',
  customer_use_new: 'Dùng khách mới', customer_code: 'Mã KH', customer_name: 'Tên KH', customer_is_new: 'Khách mới', customer_walk_code: 'KL', customer_walk_name: 'Bán cho người tiêu dùng',
  owe_rest: 'Ghi nợ phần còn thiếu {amount}', owe_title: 'Ghi nợ {amount}', owe_who: 'Khách nợ', owe_name: 'Tên khách', owe_phone: 'Số điện thoại', owe_confirm: 'Ghi nợ (Enter)',
  owe_note: 'Thu {amount} tiền mặt, phần còn lại ghi vào công nợ của khách.',
  expiry_col: 'HSD', gift_why: 'Lý do: {reason}', stock_hint: 'Tồn ở kho bán của cửa hàng, chưa gồm kho quà. Sổ kho và Báo cáo tồn kho hiện từng kho.',
  discount_pct: 'CK(%)', discount_of: 'Chiết khấu tiền {name}', discount_pct_of: 'Chiết khấu % {name}', tag_manual: 'GIẢM TAY', tag_gift: 'TẶNG',
  manual_denied: 'Tài khoản này chưa được phép giảm tay hoặc tặng quà ngoài chương trình', save: 'Lưu',
  reason_title: 'Lý do giảm tay: {name}', reason: 'Lý do (bắt buộc)', reason_ph: 'Ví dụ: khách VIP, khai trương, quầy hết hàng lành…',
  gs_title: 'Chuyển sang kho quà', gs_intro: 'Lập phiếu chuyển kho trong chi nhánh: trừ kho bán, cộng kho quà ngay.', gs_from: 'Từ kho bán {kho}, tồn {n}', gs_to: 'Sang kho quà {kho}, tồn {n}', gs_note_default: 'Chuyển hàng sang kho quà từ máy bán',
  gs_qty: 'Số lượng phải lớn hơn 0.', gs_over: 'Kho bán chỉ còn {n}, không chuyển quá số tồn.', gs_done: 'Đã chuyển {qty} {unit} {sku} sang kho quà, phiếu {no}.', gs_stock: 'Tồn kho quà', gs_issue: 'Kho quà của chi nhánh khai sai nên chưa tặng được: {why}.',
  gift_title: 'Thêm quà ngoài CTKM', gift_hint: 'Dòng quà 0đ, vẫn trừ tồn. Bắt buộc ghi lý do.', gift_item: 'Hàng tặng', gift_search_ph: 'Gõ mã / tên rồi Enter', gift_pick: 'Chọn hàng tặng.',
  gift_qty_label: 'Số lượng', gift_qty: 'Số lượng phải là số nguyên lớn hơn 0.', gift_reason_label: 'Lý do tặng (bắt buộc)', gift_reason: 'Phải nhập lý do tặng.', gift_add: 'Thêm quà',
  'err.BAD_PHONE': 'SĐT khách phải có 10 số, bắt đầu bằng 0', 'err.MISSING_NAME': 'Thiếu tên khách', 'err.UNKNOWN_CUSTOMER': 'Khách này không còn trong danh mục', 'err.UNKNOWN_CUSTOMER.hint': 'Bỏ chọn khách rồi chọn lại.',
  'err.DEBT_OFF': 'Cửa hàng chưa bật bán ghi nợ', 'err.DEBT_OFF.hint': 'Khách phải trả đủ.', 'err.DEBT_NEED_CUSTOMER': 'Ghi nợ phải có tên và SĐT người nợ',
  'err.MANUAL_REASON_REQUIRED': 'Dòng giảm tay hoặc quà tay thiếu lý do', 'err.MANUAL_DENIED': 'Tài khoản này chưa được phép tặng quà hoặc giảm ngoài chương trình khuyến mãi', 'err.MANUAL_DENIED.hint': 'Bỏ dòng giảm tay, quà ngoài CTKM rồi thanh toán lại, hoặc nhờ người được phép.', 'err.LINE_AMOUNT_INVALID': '{line}: giảm quá tiền của dòng',
  customer_orders_n: '{n} đơn', customer_existed: 'SĐT {phone} đã thuộc khách {name} ({code}): dùng khách này.', c_find: 'Tìm khách', c_find_ph: 'SĐT hoặc tên (không dấu)', c_loading: 'Đang tải danh sách khách…', c_failed: 'Không tải được danh sách khách',
  c_name: 'Khách hàng', c_tier: 'Hạng', c_points: 'Điểm hiện có', c_points_of: 'Điểm hiện có (hạng {tier})', c_excel: 'Xuất Excel', c_excel_none: 'Không có khách nào để xuất.', c_last: 'Mua gần nhất', c_email: 'Email', c_address: 'Địa chỉ', c_cut: 'Chỉ hiện {n} khách đầu. Gõ SĐT hoặc tên để tìm đúng khách.', c_history: 'Lịch sử đơn hàng · {name}', c_history_failed: 'Không tải được lịch sử đơn',
  c_spent: 'Tổng chi', c_no_order: 'Chưa có đơn hàng nào.', c_newer: 'Đơn mới hơn', c_older: 'Đơn cũ hơn', c_page: 'Trang {n}/{of}', 'err.PARTNER_UNUSABLE': 'SĐT này thuộc khách đã lưu trữ hoặc nhà cung cấp', 'err.PARTNER_UNUSABLE.hint': 'Nhờ quản lý mở lại ở danh mục.',
} as const;
