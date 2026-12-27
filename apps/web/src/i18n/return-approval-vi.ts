// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:25 AM Johnny Chu - Chu Hoàng Anh] L2-TRA-DUYET-MAN — chữ duyệt trả hàng và luật nhận trả, tiếng Việt (tiếng Anh ở return-approval-en.ts phải đủ khoá).
export const returnApprovalVi = {
  ra_tab_returns: 'Phiếu hoàn', ra_tab_requests: 'Yêu cầu duyệt', ra_condition: 'Tình trạng', ra_condition_of: 'Tình trạng {name}', ra_good: 'Nguyên vẹn', ra_bad: 'Lỗi, hết hạn', ra_no_bad_kho: 'Chi nhánh chưa khai kho hàng trả lại nên chưa nhận hàng lỗi, hết hạn được.',
  ra_need_late: 'Đơn quá hạn đổi trả: chọn hàng, ghi lý do rồi gửi yêu cầu. Người khác có quyền duyệt xong mới lập được phiếu hoàn.', ra_need_cross_shop: 'Đơn bán ở cửa hàng khác và cửa hàng này chưa nhận: chọn hàng, ghi lý do rồi gửi yêu cầu duyệt.',
  ra_send: 'Gửi yêu cầu duyệt', ra_check: 'Kiểm tra lại', ra_wait: 'Đang chờ duyệt. {name} gửi lúc {at}, lý do: {reason}.', ra_approved: '{name} đã duyệt. Lập phiếu đúng nội dung đã duyệt.', ra_approved_note: '{name} đã duyệt: {note}. Lập phiếu đúng nội dung đã duyệt.', ra_rejected: '{name} đã từ chối: {note}. Sửa lại rồi gửi yêu cầu mới được.',
  ra_loading: 'Đang tải yêu cầu…', ra_none: 'Không có yêu cầu nào trong khoảng lọc.', ra_failed: 'Không tải được yêu cầu duyệt', ra_status: 'Trạng thái', ra_all: 'Tất cả', 'ra_st.pending': 'Chờ duyệt', 'ra_st.approved': 'Đã duyệt', 'ra_st.rejected': 'Từ chối', 'ra_st.used': 'Đã lập phiếu',
  ra_kind: 'Loại', ra_late: 'Quá hạn', ra_cross: 'Cửa hàng khác', ra_goods: 'Hàng trả', ra_sent: 'Người gửi', ra_result: 'Quyết định', ra_branch: 'Nơi nhận', ra_common: 'Chung', ra_own: 'Bạn gửi yêu cầu này, người khác duyệt.',
  ra_approve: 'Duyệt', ra_reject: 'Từ chối', ra_ask_approve: 'Cho hoàn {goods} của đơn {no}, trả khách {amount}.', ra_ask_reject: 'Không cho hoàn {goods} của đơn {no}.', ra_note: 'Ghi chú (không bắt buộc)', ra_reject_reason: 'Lý do từ chối',
  rr_title: 'Nhận trả hàng', rr_intro: 'Đơn của cửa hàng khác chỉ nhận trả khi hai cửa hàng cùng mã số thuế. Hàng lỗi, hết hạn về kho hàng trả lại, không về kho bán.', rr_tax: 'Mã số thuế', rr_tax_of: 'Mã số thuế {branch}', rr_kho: 'Kho hàng trả lại', rr_kho_of: 'Kho hàng trả lại {branch}',
  rr_days: 'Hạn trả (ngày)', rr_days_of: 'Hạn trả {branch}', rr_days_common: 'chung: {n}', rr_other: 'Nhận đơn cửa hàng khác', rr_other_of: 'Nhận đơn cửa hàng khác {branch}', rr_save: 'Lưu', rr_ask: 'Lưu luật nhận trả của {branch}', rr_reason: 'Lý do đổi', rr_days_bad: 'Hạn trả từ 0 đến 60 ngày; để trống là theo hạn chung.',
} as const;
