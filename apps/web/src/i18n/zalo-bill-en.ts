// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 07:22 PM Johnny Chu - Chu Hoàng Anh] L2-BAO-ZALO — chữ mục Báo đơn vào Zalo ở Thiết lập, tiếng Anh.
import type { zaloBillVi } from './zalo-bill-vi';

export const zaloBillEn: Record<keyof typeof zaloBillVi, string> = {
  zl_title: 'Sale notices to Zalo', zl_intro: 'Once the tax invoice is sent, or the sale has nothing to declare, the sale is posted to the accounting Zalo group. Zalo failures never affect selling, printing or invoices.',
  'zl_link.none': 'Zalo is not connected: no message can be sent.', 'zl_link.simulated': 'Trial mode: no message reaches the real Zalo.',
  zl_group: 'Zalo group ID', zl_off: 'Off', zl_last: 'Latest message', zl_edit: 'Group for {branch}', zl_hint: 'Leave blank to turn notices off. Use letters without accents, digits and . _ : - only.',
  'zl_state.queued': 'Waiting', 'zl_state.sending': 'Sending', 'zl_state.sent': 'Sent', 'zl_state.failed': 'Not sent', 'zl_state.unknown': 'Delivery unknown',
};
