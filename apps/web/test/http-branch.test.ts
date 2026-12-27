// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 09:06 PM Johnny Chu - Chu Hoàng Anh] L4-QUY-R — chi nhánh rỗng (quầy chưa khai) phải tới được máy chủ, không thì màn hỏi chọn chi nhánh mãi.
import { expect, it } from 'vitest';
import type { ActionRoutes } from '@bizcity/web-shell/action-client';
import { httpCall } from '../src/model/http';

const routes = { doc: { method: 'GET', path: '/doc' }, ghi: { method: 'POST', path: '/ghi' } } as unknown as ActionRoutes;

it('GET gửi chi_nhanh rỗng nguyên nghĩa; chưa chọn thì không gửi; ô lọc rỗng khác vẫn bỏ; lệnh ghi giữ nội dung', async () => {
  const urls: string[] = [];
  const call = httpCall(routes, () => ({}), (async (u: string) => { urls.push(u); return new Response(JSON.stringify({ success: true, data: {} }), { status: 200 }); }) as typeof fetch);
  await call('doc', { chi_nhanh: '' });
  await call('doc', { chi_nhanh: '', tu: '2026-12-01', code: '' });
  await call('doc', { code: '' });
  await call('doc', { chi_nhanh: 'CN1' });
  await call('ghi', { chi_nhanh: '' });
  expect(urls).toEqual(['/doc?chi_nhanh=', '/doc?tu=2026-12-01&chi_nhanh=', '/doc', '/doc?chi_nhanh=CN1', '/ghi']);
});
