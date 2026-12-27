// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:29 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MAN — chữ màn Gửi thuế, tiếng Anh.
import type { einvoiceVi } from './einvoice-vi';

export const einvoiceEn: Record<keyof typeof einvoiceVi, string> = {
  einvoices: 'E-invoices', ei_loading: 'Loading invoices…', ei_failed: 'Could not load the e-invoice list', ei_none: 'No sales match the filter.', ei_today: 'Today', ei_excel: 'Export to Excel',
  ei_kind: 'Document type', ei_kind_sale: 'Sales invoice', ei_doc: 'Document no.', ei_time: 'Time', ei_status: 'Status', ei_no: 'Invoice no.', ei_buyer: 'Buyer', ei_tax_code: 'Tax code', ei_note: 'Error / note',
  'ei_group.sent': 'Sent {n}', 'ei_group.pending': 'Not sent {n}', 'ei_group.failed': 'Failed {n}', 'ei_group.skipped': 'Not required {n}',
  'ei_state.none': 'Not sent', 'ei_state.queued': 'In progress', 'ei_state.issued': 'Issued', 'ei_state.done': 'Accepted', 'ei_state.issue_error': 'Issue failed', 'ei_state.cqt_error': 'Tax submission failed', 'ei_state.skipped': 'Not required', 'ei_state.accounting': 'Waiting for accounting',
  'ei_issuer.none': 'E-invoicing is off for this shop', 'ei_issuer.kiot': 'Kiot issues the invoices', 'ei_issuer.accounting': 'Accounting issues the invoices', ei_issuer_label: 'Issued by', ei_issuer_change: 'Change', ei_issuer_reason: 'Reason', ei_issuer_save: 'Save',
  ei_accounting: 'Invoices are issued by accounting', ei_accounting_hint: 'Follow tax submission in Open Ketoan. Kiot only stores the buyer of each sale.',
  ei_title: 'Invoice for sale {no}', ei_issue: 'Send to tax', ei_save_buyer: 'Save buyer', ei_retry: 'Send again', ei_retry_tax: 'Resend to tax authority', ei_running: 'Sending. It continues if you close this.',
  ei_after_title: 'Customer invoice, sale {no}', ei_send_print: 'Send to tax & print bill', ei_save_print: 'Save buyer & print bill', ei_print_close: 'Print bill & close', ei_after_wait: 'Waiting for the server…', ei_after_fail: 'Could not reach the tax service. You can print the bill, close this and send again from E-invoices.',
  ei_simulated: 'Simulated provider: the invoice number has no legal value.', ei_no_date: 'No. {no}, dated {date}',
  'ei_f.tax_code': 'Tax code / ID', 'ei_f.name': 'Buyer name', 'ei_f.company': 'Company', 'ei_f.address': 'Address', 'ei_f.phone': 'Phone', 'ei_f.email': 'Email',
  'ei_state.waiting': 'Waiting for the original', 'ei_state.no_original': 'Original has no invoice', 'ei_state.not_required': 'No adjustment needed',
  ei_kind_adjust: 'Return adjustment', 'ei_adjust_open.view': 'View details', 'ei_adjust_open.retry': 'Check and resend', 'ei_adjust_open.original': 'Check the original', 'ei_adjust_open.preview': 'Preview',
  ei_adjust_title: 'Adjustment invoice for return {no}', ei_adjust_send: 'Send adjustment invoice', ei_adjust_retry: 'Resend', ei_adjust_original: 'Open the original invoice', ei_adjust_for: 'Reduces invoice {no}, dated {date}, of sale {sale}', ei_adjust_reason: 'Reason: {reason}', ei_adjust_buyer: 'Buyer: {name}', ei_adjust_tax_code: 'tax code {code}',
  'ei_adjust_hint.waiting': 'The tax authority has not accepted the original invoice yet. Finish the original before sending the adjustment.', 'ei_adjust_hint.no_original': 'The original sale has no invoice, so there is nothing to adjust.', 'ei_adjust_hint.not_required': 'The returned items are not on the original invoice, so no adjustment is needed.',
  ei_fix: 'Invoice number actions', ei_fix_lookup: 'Look up by transaction', ei_fix_attach: 'Attach an existing number', ei_fix_amend: 'Change number or date', ei_fix_save: 'Save changes', ei_fix_no: 'Invoice number', ei_fix_date: 'Invoice date', ei_fix_reason: 'Reason for the change',
  ei_fix_attach_hint: 'Use this when the invoice was created on the provider site. Kiot looks the number up, attaches it only if it exists, and does not send the invoice again.', ei_fix_attach_do: 'Look up and attach',
  ei_fix_amend_hint: 'Use this when accounting has issued a replacement invoice. Leave a field empty to keep it. The sale date does not change.',
  ei_err_no_used: 'This invoice number already belongs to another sale', 'ei_outcome.lookup': 'look up', 'ei_outcome.attach': 'attach number', 'ei_outcome.amend': 'change number or date',
  ei_tax_find: 'Look up tax code', ei_tax_finding: 'Looking up…', ei_tax_failed: 'Tax code lookup failed: enter by hand.',
  ei_paper: 'Invoice copy for the customer', ei_pdf_view: 'View PDF', ei_pdf_loading: 'Loading PDF…', ei_pdf_save: 'Download PDF', ei_mail: 'Email invoice', ei_mail_n: 'Email {n}', ei_mail_drop: 'Remove email {n}', ei_mail_remove: 'Remove', ei_mail_add: 'Add email', ei_mail_send: 'Send invoice', ei_mail_sending: 'Sending…',
  ei_mail_ok: 'Sent to {to}', ei_mail_failed: 'The email was not sent. {to}. The invoice is still valid; use Email invoice to try again.', ei_mail_empty: 'Enter at least one email', ei_mail_bad: 'Invalid email: {list}', 'ei_step.email': 'Email', 'ei_outcome.sent': 'sent', 'ei_outcome.failed': 'not sent',
  'ei_rt.no_original': 'Original sale has no invoice', 'ei_rt.waiting': 'Waiting for the original invoice', 'ei_rt.not_required': 'No adjustment needed', 'ei_rt.send': 'Send adjustment invoice', 'ei_rt.running': 'Sending adjustment invoice', 'ei_rt.retry': 'Resend adjustment invoice', 'ei_rt.done': 'Accepted by tax · {no}',
  ei_send: 'Send', ei_send_line: 'Send {name} to tax', ei_unit_price: 'Price before tax', ei_net: 'Before tax', ei_vat: 'Tax', ei_totals: 'Before tax {net}, tax {tax}, total', ei_no_line: 'No line left to declare: the sale will be marked as not required.',
  'ei_lock.paid': 'Paid lines always go on the invoice', 'ei_lock.z': 'Item is not declared for tax', 'ei_lock.under24': 'Gift of an item for under 24 months', 'ei_lock.under24_order': 'Gift in a sale with items for under 24 months',
  ei_age: 'Age group', 'ei_age.under': 'Has goods under 24 months', 'ei_age.over': 'Only goods over 24 months', 'ei_age.none': '-', ei_young: 'under 24 months', ei_young_ask: 'This order has goods under 24 months ({list}). Check the lines to send, then press send again.', ei_young_again: 'Check the lines to send, then press send again.',
  ei_all_z: 'No line is declared for tax', ei_has_z: 'Some items are on bill Z', ei_z_split: 'Undeclared items are on bill {z}.',
  ei_err_network: 'Could not reach the invoice provider', ei_err_original: 'The tax authority has not accepted the original invoice', ei_err_not_found: 'The provider cannot find the invoice', ei_err_rate: 'Invalid tax rate', ei_err_buyer: 'Buyer details or tax code are wrong: correct them and send again',
  ei_log: 'Log', ei_log_auto: 'automatic', 'ei_step.request': 'Request', 'ei_step.lookup': 'Lookup', 'ei_step.issue': 'Issue', 'ei_step.cqt': 'Tax submission',
  'ei_outcome.queued': 'queued', 'ei_outcome.skipped': 'not required', 'ei_outcome.accounting': 'handed to accounting', 'ei_outcome.retry': 'sent again', 'ei_outcome.issued': 'number received', 'ei_outcome.tax_accepted': 'accepted by tax', 'ei_outcome.rejected': 'rejected', 'ei_outcome.unknown': 'result unknown', 'ei_outcome.stopped': 'stopped',
};
