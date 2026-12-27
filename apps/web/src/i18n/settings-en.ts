// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:25 PM Johnny Chu - Chu Hoàng Anh] P5-MP — chữ màn Thiết lập, tiếng Anh.
import type { settingsVi } from './settings-vi';

export const settingsEn: Record<keyof typeof settingsVi, string> = {
  settings: 'Settings', st_forbidden: 'You do not have permission to view settings', st_read_only: 'View only. Someone with permission to change settings can edit this.',
  dc_title: 'Receipt numbers', dc_intro: 'Choose how each branch numbers its sales and returns. Existing receipts keep their numbers.', dc_branch: 'Branch', dc_no_branch: 'Counters without a branch', dc_style: 'Number style', dc_next_sale: 'Next sale', dc_next_return: 'Next return', dc_by_year: '{series} by year', dc_edit: 'Change', dc_edit_title: 'Receipt numbers for {branch}', dc_save: 'Save',
  'dc_style.kiot': 'By year', 'dc_style.bt': 'By shop', 'dc_style.htsoft': 'Continue from the old software',
  'dc_hint.kiot': 'Example HD-2026-0001', 'dc_hint.bt': 'Example 26001BT10000, return 26001.B00001', 'dc_hint.htsoft': 'Example 26001AA20505, return 26001.A00269',
  'dc_f.shop_code': 'Shop code in the number', 'dc_f.last_sale': 'Last sale number used', 'dc_f.last_return': 'Last return number used', dc_start_hint: 'The shop code is up to 5 letters and digits. Leave both numbers empty to continue from the current ones. The next receipt is the number you enter plus 1.',
  sw_title: 'Sale hours', sw_intro: 'Outside these hours the counter cannot create sales or exchanges. Returns, debt collection and incoming transfers still work.', 'sw_f.open': 'Opens', 'sw_f.close': 'Closes', sw_all_day: 'All day', sw_custom: 'Custom', sw_default: 'Default', sw_edit_title: 'Sale hours for {branch}', sw_hint: 'Use the form 06:30. Equal times mean all day; leave both empty to return to the default.',
  mt_title: 'Minimum order', mt_intro: 'Orders below this total cannot be created, so no zero-value order reaches the tax office. Exchanged goods still count toward the full total.', mt_label: 'Minimum order total (VND)', mt_hint: 'Use 0 to turn this off.', mt_saved: 'Saved',
  si_title: 'Store details', si_intro: 'Printed at the top and bottom of receipts and shift slips. Empty fields are not printed.', si_scope: 'Applies to', si_all: 'Whole store', si_registered: 'Registered store name', si_inherit: 'Same as whole store', si_preview: 'Receipt header', si_saved: 'Saved. Other counters pick this up after reloading the page.', si_bad_logo: 'The logo address must start with https://',
  'si_f.name': 'Store name', 'si_f.phone': 'Phone number', 'si_f.address': 'Address', 'si_f.hours': 'Opening hours', 'si_f.website': 'Website or Facebook', 'si_f.logo': 'Logo image address',
  'si_eg.name': 'Leave empty to use the registered name', 'si_eg.phone': 'e.g. 19001234', 'si_eg.address': 'e.g. 1 Sample Street, Hanoi', 'si_eg.hours': 'e.g. 7h - 21h30', 'si_eg.website': 'e.g. mystore.vn', 'si_eg.logo': 'https://…',
};
