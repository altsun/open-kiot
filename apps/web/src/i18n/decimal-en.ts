// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:10 AM Johnny Chu - Chu Hoàng Anh] L1-SO-LE — chữ bán số lẻ, tiếng Anh.
import type { decimalVi } from './decimal-vi';
export const decimalEn: Record<keyof typeof decimalVi, string> = {
  dq_title: 'Decimal quantities', dq_intro: 'When on, the units marked below can be sold with up to 3 decimal places, for example 0.325 Kg. Other units are still sold in whole numbers. Existing orders do not change.',
  dq_off: 'Off, whole numbers only', dq_on: 'On for the marked units', dq_saved_on: 'Decimal quantities are on', dq_saved_off: 'Decimal quantities are off',
  dq_units: 'Units sold in decimals', dq_find: 'Search by code or name', dq_marked: '{n} units marked. Search for an item to mark more.', dq_found: '{n} units found', dq_ratio: 'Ratio', dq_allow: 'Decimals',
  dq_allow_of: 'Decimals for {name}, {unit}', dq_marked_one: '{name}: {unit} can be sold in decimals', dq_unmarked: '{name}: {unit} is sold in whole numbers only', dq_none: 'No units yet.', dq_page: 'Page {page}/{pages}',
  unit_rounded: 'Changed to {unit}: quantity {from} → {to}', gift_qty_decimal: 'Quantity must be above 0, with at most 3 decimal places.',
};
