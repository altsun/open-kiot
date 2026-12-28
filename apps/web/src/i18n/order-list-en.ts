// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:34 AM Johnny Chu - Chu Hoàng Anh] L2-DHQL — order list strings, English (same keys as order-list-vi.ts).
import type { orderListVi } from './order-list-vi';

export const orderListEn: Record<keyof typeof orderListVi, string> = {
  ol_source_all: 'All sources', ol_export: 'Export Excel', ol_export_none: 'No orders to export.', ol_export_failed: 'Could not export to Excel.', ol_sheet: 'Orders', ol_sum: 'Total of {n} orders', ol_no_match: 'No order matches the column filters.',
  'ol_kt.source': 'Accounting', 'ol_kt.title': 'Accounting sale {no}', 'ol_kt.count': '{orders} · {n} accounting sale(s) (not summed)', 'ol_kt.not_summed': 'Sales entered by accounting are not summed: the counter did not take that money', 'ol_kt.gone': 'This document is gone. Accounting may have withdrawn its approval.',
  'ol_kt.view_only': 'Entered by accounting — view only here, not part of shifts / drawer / counter reports. Return, edit or cancel it in the accounting software (BH10 / BH11).',
  'ol_kt.unreachable': 'Could not read new accounting sales; counter orders are complete.', 'ol_kt.permission': 'The accounting key may not read sales documents, so accounting sales are missing.', 'ol_kt.missing': 'The Sales documents module is off in accounting, so there are no accounting sales.', 'ol_kt.bad_rows': 'Some accounting sales could not be read, so the list may be incomplete.',
  'ol_kt.cut': 'Too many accounting sales; only the latest 2,000 are shown. Narrow the dates.', 'ol_kt.covered': 'Accounting sales are only available from {from}.',
  ol_printed: 'Bill print', 'ol_printed.all': 'All orders', 'ol_printed.yes': 'Printed', 'ol_printed.no': 'Not printed', 'ol_printed.times': 'Printed {n} time(s)', ol_note_add: 'Add note', ol_note_edit: 'Edit note', ol_note_save: 'Save note', ol_note_cancel: 'Cancel',
  ol_debt_qr: 'QR for the debt', ol_debt_qr_title: 'QR for the debt · {no}', ol_debt_qr_hint: 'This code records no payment. Once the money arrives, use Collect debt and choose Bank transfer.',
  ot_skipped: 'No tax invoice needed', ot_view: 'View invoice',
};
