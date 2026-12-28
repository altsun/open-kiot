// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:36 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER-GIAY-MAN — chữ mục Voucher giấy ở Thiết lập, tiếng Anh.
import type { paperAdminVi } from './paper-admin-vi';

export const paperAdminEn: Record<keyof typeof paperAdminVi, string> = {
  vg_title: 'Paper vouchers', vg_intro: 'Fixed-value paper vouchers the counter accepts as payment. Each accepted type adds a line to the split payment box, collected by number of sheets.', vg_new: 'Add type', vg_none: 'No type yet: the counter does not accept paper vouchers.',
  vg_code: 'Type code', vg_name: 'Name on receipt', vg_value: 'Value of one sheet', vg_method: 'Payment method code in accounting (blank = VOUCHER)', vg_method_short: 'Accounting method', vg_branch: 'Accepting branch (blank = all branches)', vg_branch_short: 'Branch', vg_all: 'All branches',
  vg_state: 'Status', vg_on: 'Accepted', vg_off: 'Not accepted', vg_stop: 'Stop accepting', vg_stop_of: 'Stop accepting {name}', vg_resume: 'Accept again', vg_resume_of: 'Accept {name} again', vg_edit: 'Edit type {name}',
  vg_saved: 'Saved {name}.', vg_stopped: 'No longer accepting {name}. Past sales are unchanged.', vg_resumed: 'Accepting {name} again.',
  'vg_bad.code': 'Type code: letters without accents, digits, - _, up to 20 characters.', 'vg_bad.name': 'Enter the name on the receipt.', 'vg_bad.value': 'The value must be a whole amount above 0.', 'vg_bad.method': 'Method code: letters without accents, digits, - _.', 'vg_bad.branch': 'Use the branch code from the counter settings, or leave blank.',
};
