// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:22 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH-QUAY — bản tiếng Anh, cùng khoá với customer-vi.ts.
export const customerEn = {
  cf_add: 'Add customer', cf_found: 'Existing customer', cf_edit: 'Edit customer', cf_phone: 'Phone number *', cf_name: 'Customer name *', cf_email: 'Email', cf_address: 'Address', cf_tax_code: 'Tax code', cf_tax_ph: 'If the customer needs a company invoice',
  cf_add_hint: 'The customer is listed right away, no order needed. If the phone already belongs to a customer, their details are shown.', cf_found_edit: 'Phone {phone} already has a customer. Edit if needed, then save; the phone cannot change.',
  cf_found_view: 'Phone {phone} already has a customer. The store has not enabled editing customers at the counter, so this is view only.', cf_edit_hint: 'Phone {phone} cannot change. Leave a field empty to keep the old value.',
  cf_save: 'Save customer', cf_save_pick: 'Save and choose', cf_pick: 'Choose this customer', cf_pick_only: 'Choose without editing', cf_saving: 'Saving…',
  cf_bad_name: 'Enter the customer name', cf_bad_name_long: 'The name is longer than 200 characters', cf_bad_phone: 'The phone must have 10 digits and start with 0', cf_bad_address: 'The address is longer than 500 characters', cf_bad_email: 'The email is not valid',
  cf_bad_tax: 'The tax code must have 10 digits, 12 for a citizen ID, or 13 for a branch',
  cb_add: '+ Add customer', cb_add_hint: 'Add a new customer now, without an order', cb_today: 'Customers today', cb_shop: 'Customer history', cb_shop_of: 'Purchase history of the chosen customer', cb_shop_all: 'Open the customer list',
  cb_owes: 'Owes {amount} · Collect', cb_owes_hint: 'This customer owes money: open their history and collect per order', cb_tax: 'Tax code', cb_edit: 'Edit', cb_edit_name: 'Edit name', cb_edit_address: 'Edit address', cb_edit_tax: 'Edit tax code', cb_edit_email: 'Edit email', cb_edit_hint: 'Edit customer details (the phone stays)',
  cb_edit_off: 'The store has not enabled editing customers at the counter', cb_edit_new: 'New customer: saved with this order, editable afterwards', cb_added: 'Added customer {name} ({phone})', cb_existed: 'Existing customer: {name} ({phone})', cb_edited: 'Saved customer {name} ({phone})',
  cf_birthday: 'Birthday', cf_need: 'needed for the promotion',
};
