// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:34 AM Johnny Chu - Chu Hoàng Anh] L2-DHQL — order list strings, English (same keys as order-list-vi.ts).
import type { orderListVi } from './order-list-vi';

export const orderListEn: Record<keyof typeof orderListVi, string> = {
  ol_source_all: 'All sources', ol_export: 'Export Excel', ol_export_none: 'No orders to export.', ol_export_failed: 'Could not export to Excel.', ol_sheet: 'Orders', ol_sum: 'Total of {n} orders', ol_no_match: 'No order matches the column filters.',
  'ol_tax.done': 'Sent to tax · {no}', 'ol_tax.cqt': 'Resend to tax office · {no}', 'ol_tax.running': 'Sending invoice', 'ol_tax.retry': 'Resend invoice', 'ol_tax.skipped': 'No tax invoice needed', 'ol_tax.send': 'E-invoice', ol_tax_view: 'View invoice',
};
