// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:50 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — English strings (same keys as invoiced-vi.ts).
import type { invoicedVi } from './invoiced-vi';

export const invoicedEn: Record<keyof typeof invoicedVi, string> = {
  tz_title: 'Invoiced stock',
  tz_intro: 'When on, only stock with a purchase invoice can be sold. The stock column shows that part, with the uninvoiced part next to it, e.g. 4 (+6 Z). Figures come from Open Kế toán; after 15 minutes without an update the counter sells as if this were off.',
  tz_hint: 'The rest has no purchase invoice and is only for bill Z gifts. Ledger at {at}',
  tz_branch: 'Branch',
  tz_state: 'Status',
  tz_common: 'Default branch',
  tz_failed: 'Could not read the setting',
  tz_off: 'Off',
  tz_unlinked: 'On, not linked to the ledger, so nothing is blocked',
  tz_issue: 'On, no figures yet: {issue}',
  tz_waiting: 'On, waiting for the first figures',
  tz_fresh: 'Blocking. {n} items, taken at {at}',
  tz_stale: 'Figures expired, nothing is blocked. Taken at {at}',
  tz_unsure: '{n} items are waiting for the ledger to finish posting.',
  tz_turn_on: 'Turn on',
  tz_turn_off: 'Turn off',
  tz_turn_on_of: 'Turn on invoiced stock at {branch}',
  tz_turn_off_of: 'Turn off invoiced stock at {branch}',
  tz_ask: 'Once figures arrive, counters of this branch cannot sell beyond the invoiced part. Turn on?',
  'err.INVOICED_STOCK_SHORT': 'Over the invoiced stock: {items}',
  'err.INVOICED_STOCK_SHORT.hint': 'The rest of the stock has no purchase invoice yet. Reduce the quantity or wait for the purchase invoice.',
};
