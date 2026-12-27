// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:40 PM Johnny Chu - Chu Hoàng Anh] L1-KHUNG — MODEL thuần: đổi mật khẩu ở quầy (ADAPT open-pos@104b3075:react/src/api/mePassword.ts). Luật cuối cùng ở máy chủ; ở đây chỉ báo sớm tại đúng ô.
export type PasswordField = 'current' | 'next' | 'confirm';
export type PasswordInput = Record<PasswordField, string>;
/** Khoá chữ theo ô; rỗng = hợp lệ. */
export type PasswordErrors = Partial<Record<PasswordField, string>>;
/** Lõi đòi 10 ký tự (OpenPOS 8). */
export const PASSWORD_MIN = 10;

export function passwordErrors(v: PasswordInput): PasswordErrors {
  const e: PasswordErrors = {};
  if (v.current === '') e.current = 'pw_need_current';
  if ([...v.next].length < PASSWORD_MIN) e.next = 'pw_too_short';
  else if (v.next === v.current) e.next = 'pw_same';
  if (v.confirm === '') e.confirm = 'pw_need_confirm';
  else if (v.confirm !== v.next) e.confirm = 'pw_mismatch';
  return e;
}

/** Lời từ chối của máy chủ thuộc ô nào: sai mật khẩu hiện tại, mật khẩu mới yếu; còn lại là lỗi chung. */
export function passwordRefusal(error: unknown): { field: PasswordField | null; message: string | null } {
  const x = error as { message?: string; details?: { reason?: string } } | null;
  const reason = x?.details?.reason;
  if (reason === 'AUTH_INVALID_CREDENTIALS') return { field: 'current', message: null };
  return { field: reason === 'AUTH_PASSWORD_WEAK' ? 'next' : null, message: x?.message ?? null };
}
