// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:29 PM Johnny Chu - Chu Hoàng Anh] L2-QR-CH — chữ của màn Cấu hình QR, tiếng Anh; đủ khoá với qr-config-vi.ts.
import type { qrConfigVi } from './qr-config-vi';

export const qrConfigEn: Record<keyof typeof qrConfigVi, string> = {
  qc_title: 'QR setup', qc_views: 'QR setup views', qc_mine: 'This shop', qc_all: 'All shops', qc_denied: 'This account cannot open the overview', qc_loading: 'Loading QR setup…', qc_failed: 'Could not load the QR setup',
  qc_sent: 'Sent. The rollout team will review it.', qc_missing: 'Still missing: {what}.', qc_tick: 'Please tick the box to confirm the details are correct.', qc_still: 'This shop still needs:',
  qc_by: 'Sent by {who} at {when}. To change it, edit and press Send again.', qc_admin_note: 'Reviewer note', 'qc_shop.pending': 'All details sent, waiting for review', 'qc_shop.approved': 'Approved',
  'qc_shop.rejected': 'Please send again', 'qc_need.qr_image': 'QR code photo', 'qc_need.bill_image': 'receipt photo', 'qc_need.submitter_name': 'name of the person filling this in', 'qc_need.contact_phone': 'their phone number',
  'qc_need.submitter_role': 'their role in the shop', 'qc_label.qr_image': 'QR code photo', 'qc_label.bill_image': 'Receipt photo', 'qc_ph.qr_image': 'The code customers scan',
  'qc_ph.bill_image': 'A receipt printed at the counter', qc_new: 'New photo', qc_have: 'Saved', qc_none: 'None yet', qc_choose: 'Choose a photo', qc_change: 'Choose another photo', qc_image_failed: 'Could not load the photo',
  qc_image_loading: 'Loading photo…', qc_who: 'Who is filling this in', qc_who_hint: 'So the rollout team can call back if something is unclear.', qc_bill: 'Receipt details and bank account',
  qc_bill_hint: 'Optional: leave blank if unsure, the rollout team reads it from the photos.', 'qc_f.submitter_name': 'Full name', 'qc_f.contact_phone': 'Phone / Zalo', 'qc_f.submitter_role': 'Role in the shop',
  'qc_f.bill_shop_name': 'Shop name on the receipt', 'qc_f.bill_phone': 'Phone on the receipt', 'qc_f.bill_address': 'Address on the receipt', 'qc_f.bank_bin': 'Bank', 'qc_f.account_number': 'Account number',
  'qc_f.account_holder': 'Account holder', 'qc_f.shop_note': 'Note', qc_bank_none: '— Choose a bank —', 'qc_role.lead': 'Shop lead', 'qc_role.manager': 'Shop manager', 'qc_role.seller': 'Sales staff', 'qc_role.cashier': 'Cashier',
  'qc_role.owner': 'Shop owner', qc_note: 'Notes and requests', qc_optional: 'Optional.', qc_note_ph: 'Any feedback, question or request…',
  qc_confirm: 'I confirm the details and photos belong to this shop, and the QR code is the one customers scan at the counter.', qc_send: 'Send', qc_resend: 'Send again', qc_sending: 'Sending…',
  qc_all_failed: 'Could not load the overview', qc_filter: 'Filter by state', qc_progress: '{n}% of shops sent both photos', qc_find: 'Find a shop', qc_find_ph: 'Code, name, account, sender, phone', qc_excel: 'Export to Excel',
  qc_count: '{n} shops', qc_nothing: 'No shop matches', qc_never: 'Nothing sent yet', 'qc_g.all': 'All', 'qc_g.full': 'Both photos', 'qc_g.no_qr': 'No QR photo', 'qc_g.no_bill': 'No receipt photo', 'qc_g.missing': 'Nothing sent',
  'qc_g.approved': 'Approved', 'qc_c.branch': 'Shop', 'qc_c.images': 'Photos', 'qc_c.bill': 'On the receipt', 'qc_c.account': 'Account', 'qc_c.sender': 'Sender', 'qc_c.note': 'Shop note', 'qc_c.review': 'Review',
  'qc_s.none': 'Nothing sent', 'qc_s.no_qr': 'No QR photo', 'qc_s.no_bill': 'No receipt photo', 'qc_s.approved': 'Approved', 'qc_s.rejected': 'Asked to resend', 'qc_s.pending': 'Waiting', 'qc_view.qr_image': 'View QR photo',
  'qc_view.bill_image': 'View receipt photo', 'qc_no.qr_image': 'No QR photo', 'qc_no.bill_image': 'No receipt photo', qc_copy: 'Click to copy the account number', qc_copied: 'Copied!', qc_sent_at: '{when} · attempt {n}',
  qc_read: 'Click to read the whole note', qc_note_of: 'Note from {shop}', qc_admin_note_of: 'Reviewer note for {shop}', qc_note_required: 'Say what needs to be sent again.', qc_approve: 'Approve', qc_reject: 'Ask to resend',
};
