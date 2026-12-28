// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:59 AM Johnny Chu - Chu Hoàng Anh] L2-NGUON-MAN — chữ mục Nguồn bán ở Thiết lập và báo cáo dùng voucher, tiếng Anh.
import type { saleSourceVi } from './sale-source-vi';
export const saleSourceEn: Record<keyof typeof saleSourceVi, string> = {
  nb_title: 'Sale sources', nb_intro: 'Where an order comes from: walk-in, Zalo, marketplaces. Cashiers pick the source when selling; order lists, reports and promotions filter by it.', nb_new: 'Add sale source', nb_edit: 'Edit sale source {name}', nb_edit_short: 'Edit', nb_saved: 'Sale source {name} saved.',
  nb_code: 'Source code', nb_name: 'Source name', nb_kind: 'Channel type', 'nb_kind.online': 'Online', 'nb_kind.offline': 'In store', nb_order: 'Order', nb_order_new: 'Order (blank = last)', nb_state: 'Status', nb_on: 'In use', nb_off: 'Stopped', nb_used: 'has orders', nb_used_hint: 'Past orders keep the source name they were sold with; renaming here does not change them.',
  nb_stop: 'Stop using', nb_stop_of: 'Stop using source {name}', nb_resume: 'Use again', nb_resume_of: 'Use source {name} again', nb_stopped: 'Source {name} is no longer in use.', nb_resumed: 'Source {name} is in use again.',
  'nb_bad.code': 'Source code: unaccented letters, digits, underscore, up to 32 characters.', 'nb_bad.name': 'Enter the source name.', 'nb_bad.order': 'Order: a whole number from 0 to 100,000.',
  vr_open: 'Report', vr_title: 'Voucher usage of campaign {code}', vr_from: 'Sold from', vr_to: 'Sold to', vr_branch: 'Branch', vr_uses: 'Codes used', vr_amount: 'Discount given', vr_sales: 'Sales of orders with a voucher', vr_total: 'Total', vr_none: 'No order used a voucher of this campaign in the selected dates.', vr_order: 'The end date is before the start date.', vr_note: 'Cancelled orders are not counted.',
};
