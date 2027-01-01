// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2027-01-01 01:21 AM Johnny Chu - Chu Hoàng Anh] DN-BO-DON-VI — mã giữ chỗ không bao giờ ra khỏi máy; mã thật thì giữ nguyên.
import { forgotInput, signInInput } from '@bizcity/web-shell/auth-model';
import { expect, it, vi } from 'vitest';
import { ONE_SHOP, withoutPlaceholder } from '../src/model/sign-in';

const form = { email: 'chu@vi-du.test', password: 'x' };
it('một cửa hàng: đăng nhập và quên mật khẩu không gửi mã đơn vị', async () => {
  const goi = vi.fn(async () => null), call = withoutPlaceholder(goi);
  await call('core.auth.login', signInInput(form, ONE_SHOP));
  await call('core.auth.password.forgot', forgotInput(form, ONE_SHOP));
  expect(goi.mock.calls.map((c) => (c as unknown[])[1])).toEqual([form, { email: form.email }]);
});
it('đã khai mã cửa hàng: mã được gửi nguyên', async () => {
  const goi = vi.fn(async () => null), o = { timeoutMs: 1 };
  await withoutPlaceholder(goi)('core.auth.login', signInInput({ ...form, tenantCode: 'cua-hang-2' }), o);
  expect(goi).toHaveBeenCalledWith('core.auth.login', { ...form, tenantCode: 'cua-hang-2' }, o);
});
