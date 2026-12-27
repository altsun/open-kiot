// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:18 PM Johnny Chu - Chu Hoàng Anh] L2-MAN-TIEN — chữ của thu nợ đơn và sửa hình thức khoản đã thu, tiếng Anh; đủ khoá với debt-vi.ts.
import type { debtVi } from './debt-vi';

export const debtEn: Record<keyof typeof debtVi, string> = {
  dt_open: 'Collect this debt', dt_title: 'Collect debt of {no}', dt_remaining: 'Outstanding', dt_collected: 'Debt collected', dt_history: 'Debt collections', dt_amount: 'Amount', dt_method: 'Payment method', dt_ref: 'Transaction code',
  dt_collect: 'Collect', dt_again: 'Send again', dt_pick: 'Pick a payment method.', dt_bad: 'Cannot read the amount.', dt_zero: 'The amount must be above 0.', dt_over: 'Cannot collect more than the outstanding {amount}.',
  dt_unsure: 'No answer from the server yet. Press Send again: the receipt is not recorded twice.', dt_expired: 'An earlier attempt has no known result and is too old to send again. Check what the order has already received before recording more.',
  fx_edit: 'Edit', fx_open: 'Edit method {what}', fx_title: 'Edit payment method', fx_total: 'Amount received', fx_hint: 'Change the method, or add a row to split. The total must equal the amount received.', fx_method: 'Method {n}', fx_amount: 'Amount {n}',
  fx_drop: 'Remove row {n}', fx_add: 'Add a method', fx_reason: 'Reason', fx_save: 'Save', fx_bad: 'Each row needs an amount above 0.', fx_same: 'One row per method.', fx_left: 'Off by {amount} from the amount received.', fx_log: 'Method change log',
  shift_debt_cash: 'Cash debt collected', shift_debt_methods: 'Debt collected this shift',
};
