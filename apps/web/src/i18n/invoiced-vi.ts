// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:50 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — chữ tiếng Việt của nhóm màn này.
export const invoicedVi = {
  tz_title: 'Tồn có hoá đơn',
  tz_intro: 'Bật thì hàng bán chỉ bán được phần tồn có hoá đơn đầu vào. Cột tồn hiện phần đó, phần không hoá đơn nằm cạnh, ví dụ 4 (+6 Z). Số lấy từ Open Kế toán; quá 15 phút chưa lấy lại được thì quầy bán như khi tắt.',
  tz_hint: 'Còn lại không có hoá đơn đầu vào, chỉ dùng cho quà bill Z. Kế toán lúc {at}',
  tz_branch: 'Chi nhánh',
  tz_state: 'Tình trạng',
  tz_common: 'Chi nhánh chung',
  tz_failed: 'Không đọc được cài đặt',
  tz_off: 'Đang tắt',
  tz_unlinked: 'Đã bật, chưa nối Kế toán nên chưa chặn',
  tz_issue: 'Đã bật, chưa lấy được số: {issue}',
  tz_waiting: 'Đã bật, đang chờ lấy số lần đầu',
  tz_fresh: 'Đang chặn. {n} mặt hàng, lấy lúc {at}',
  tz_stale: 'Số quá hạn nên không chặn. Lấy lúc {at}',
  tz_unsure: '{n} mặt hàng đang chờ Kế toán ghi xong phiếu.',
  tz_turn_on: 'Bật',
  tz_turn_off: 'Tắt',
  tz_turn_on_of: 'Bật tồn có hoá đơn ở {branch}',
  tz_turn_off_of: 'Tắt tồn có hoá đơn ở {branch}',
  tz_ask: 'Từ lúc lấy được số, quầy của chi nhánh này không bán được hàng vượt phần có hoá đơn. Bật?',
  'err.INVOICED_STOCK_SHORT': 'Bán quá tồn có hoá đơn: {items}',
  'err.INVOICED_STOCK_SHORT.hint': 'Phần còn lại trong kho chưa có hoá đơn đầu vào. Giảm số lượng, hoặc chờ kế toán nhập hoá đơn mua.',
};
