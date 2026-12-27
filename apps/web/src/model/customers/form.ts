// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:22 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH-QUAY — MODEL thuần: hộp Thêm khách / Sửa khách. Luật theo open-pos@104b3075:react/src/api/customerGateway.ts:32,96; máy chủ kiểm lại cùng luật.
import { fullPhone } from '../sale/customer';
import type { Customer } from './api';

export type CustomerField = 'phone' | 'name' | 'address' | 'tax_code' | 'email' | 'birthday';
export type CustomerForm = Record<CustomerField, string>;
export interface FormIssue { field: CustomerField; issue: 'name' | 'name_long' | 'phone' | 'address' | 'tax' | 'email' }

/** Chữ đang gõ ở ô tìm: trông như SĐT thì điền ô SĐT, không thì điền ô tên. */
export function firstForm(typed: string): CustomerForm {
  const x = typed.trim(), isPhone = /^[\d\s+().-]{6,}$/.test(x);
  return { phone: isPhone ? x : '', name: isPhone ? '' : x, address: '', tax_code: '', email: '', birthday: '' };
}
export const formOf = (c: Customer): CustomerForm => ({ phone: c.phone || c.code, name: c.name, address: c.address, tax_code: c.tax_code, email: c.email, birthday: c.birthday ?? '' });

export function checkForm(v: CustomerForm, adding: boolean): FormIssue | null {
  const name = v.name.trim(), tax = v.tax_code.trim(), email = v.email.trim();
  if (adding && !fullPhone(v.phone)) return { field: 'phone', issue: 'phone' };
  if (!name) return { field: 'name', issue: 'name' };
  if (name.length > 200) return { field: 'name', issue: 'name_long' };
  if (v.address.trim().length > 500) return { field: 'address', issue: 'address' };
  if (tax && !/^(\d{10}|\d{12}|\d{13}|\d{10}-\d{3})$/.test(tax)) return { field: 'tax_code', issue: 'tax' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { field: 'email', issue: 'email' };
  return null;
}
/** Ô mà máy chủ chê: máy chủ nêu tên ô, hoặc mã lỗi nói về SĐT. */
export function fieldOf(error: unknown): CustomerField | null {
  const d = ((error ?? {}) as { details?: { field?: string; code?: string } }).details;
  if (d?.code === 'PARTNER_UNUSABLE' || d?.code === 'BAD_PHONE') return 'phone';
  return (['phone', 'name', 'address', 'tax_code', 'email', 'birthday'] as const).find((f) => f === d?.field) ?? null;
}
