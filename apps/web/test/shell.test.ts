// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:43 PM Johnny Chu - Chu Hoàng Anh] L1-KHUNG — địa chỉ màn, tự tải lại khi có bản mới, kiểm mật khẩu tại máy.
import { describe, expect, it } from 'vitest';
import { passwordErrors, passwordRefusal } from '../src/model/password';
import { isAdminHash, isHomeHash, parseHash } from '../src/model/route';
import { isStaleChunk, reloadForNewVersion } from '../src/model/stale-chunk';

describe('L1-KHUNG địa chỉ', () => {
  it('địa chỉ trống là màn bán; quản trị và màn có mã mô-đun vào khung quản trị; còn lại không có trang', () => {
    for (const h of ['', '#', '#/', '#/?khach=1']) expect(isHomeHash(h), h).toBe(true);
    for (const h of ['#/quan-tri', '#/kiot.quay/list', '#/core.users/detail/7?q=x']) expect([isHomeHash(h), isAdminHash(h)], h).toEqual([false, true]);
    for (const h of ['#/khong-co', '#/quan-tri-khac', '#/khong-co/a.b']) expect([isHomeHash(h), isAdminHash(h)], h).toEqual([false, false]);
    expect(parseHash('#/quan-tri').screen).toBe('');
  });
});

describe('L1-KHUNG bản mới', () => {
  const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
  it('chỉ lỗi tải tệp màn mới coi là có bản mới', () => {
    expect(isStaleChunk(new TypeError('Failed to fetch dynamically imported module: http://x/OrdersPage-a1.js'))).toBe(true);
    expect(isStaleChunk(new TypeError('Failed to fetch'))).toBe(false);
    expect(isStaleChunk(null)).toBe(false);
  });
  it('tải lại một lần; trong 30 giây không tải lại nữa, sau đó thì được', () => {
    const s = store();
    let n = 0;
    const at = (now: number) => reloadForNewVersion(() => { n++; }, now, s);
    expect([at(100_000), at(129_999), at(130_000)]).toEqual([true, false, true]);
    expect(n).toBe(2);
  });
  it('không ghi được dấu chống lặp thì không tự tải lại', () => {
    let n = 0;
    expect(reloadForNewVersion(() => { n++; }, 1, { getItem: () => null, setItem: () => { throw new Error('chặn'); } })).toBe(false);
    expect(n).toBe(0);
  });
});

describe('L1-KHUNG đổi mật khẩu', () => {
  const v = (current: string, next: string, confirm = next) => passwordErrors({ current, next, confirm });
  it('báo đúng ô: thiếu mật khẩu hiện tại, mới dưới 10 ký tự, trùng mật khẩu cũ, hai ô không khớp', () => {
    expect(v('', '')).toEqual({ current: 'pw_need_current', next: 'pw_too_short', confirm: 'pw_need_confirm' });
    expect(v('cu', '123456789')).toEqual({ next: 'pw_too_short' });
    expect(v('mat-khau-cu', 'mat-khau-cu')).toEqual({ next: 'pw_same' });
    expect(v('cu', 'mat-khau-moi', 'mat-khau-mo')).toEqual({ confirm: 'pw_mismatch' });
    expect(v('cu', 'mat-khau-moi')).toEqual({});
  });
  it('lời từ chối của máy chủ về đúng ô, lỗi khác là lỗi chung', () => {
    expect(passwordRefusal({ message: 'x', details: { reason: 'AUTH_INVALID_CREDENTIALS' } })).toEqual({ field: 'current', message: null });
    expect(passwordRefusal({ message: 'Mật khẩu quá dễ đoán', details: { reason: 'AUTH_PASSWORD_WEAK' } })).toEqual({ field: 'next', message: 'Mật khẩu quá dễ đoán' });
    expect(passwordRefusal(new TypeError('Failed to fetch'))).toEqual({ field: null, message: 'Failed to fetch' });
  });
});
