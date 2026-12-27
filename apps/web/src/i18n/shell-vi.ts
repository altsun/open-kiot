// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:40 PM Johnny Chu - Chu Hoàng Anh] L1-KHUNG — chữ khung ứng dụng và đầu trang, tiếng Việt (câu theo RouteError, PosHeader, ChangePasswordDialog của OpenPOS).
export const shellVi = {
  crash_title: 'Không mở được màn này', crash_text: 'Có lỗi khi mở màn. Bấm Tải lại để thử lại; vẫn lỗi thì báo người hỗ trợ.', crash_stale: 'POS vừa được cập nhật. Bấm Tải lại để dùng bản mới.',
  crash_reloading: 'Đã có bản POS mới, đang tải lại…', crash_reload: 'Tải lại', to_sale: 'Về màn bán', crash_detail: 'Chi tiết cho người hỗ trợ', page_404: '404 - Không có trang này',
  account: 'Nhân viên phụ trách', account_title: 'Tài khoản: đổi mật khẩu, đăng xuất',
  shift_btn_open_title: 'Mở ca: đếm tiền đầu ca trong két rồi mở ca để bán', shift_btn_close_title: 'Chốt ca: đếm két theo mệnh giá, xem việc còn dở, in phiếu chốt ca',
  admin_open: 'Mở trang quản trị', admin_loading: 'Đang tải…',
  pw_title: 'Đổi mật khẩu', pw_hint: 'Mật khẩu dùng chung cho mọi cửa hàng và trang quản trị.', pw_current: 'Mật khẩu hiện tại', pw_next: 'Mật khẩu mới', pw_confirm: 'Nhập lại mật khẩu mới',
  pw_need_current: 'Nhập mật khẩu hiện tại', pw_too_short: 'Mật khẩu mới cần ít nhất {min} ký tự', pw_same: 'Mật khẩu mới phải khác mật khẩu hiện tại', pw_need_confirm: 'Nhập lại mật khẩu mới', pw_mismatch: 'Hai ô mật khẩu mới không khớp',
  pw_wrong: 'Mật khẩu hiện tại không đúng', pw_failed: 'Không đổi được mật khẩu', pw_busy: 'Đang đổi…', pw_done: 'Đã đổi mật khẩu.', pw_cancel: 'Huỷ',
} as const;
