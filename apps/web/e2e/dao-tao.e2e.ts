// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 09:52 PM Johnny Chu - Chu Hoàng Anh] L4-DAO-TAO — E2E màn Đào tạo trên API + PostgreSQL thật; trang YouTube được chặn, không ra mạng.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { open } from './mau';

test('chưa có bài thì nhắc liên hệ quản lý; có bài thì chọn bên trái, xem bên phải: video nhúng, mô tả, câu hỏi bấm mới mở, tài liệu mở tab mới', async ({ page }) => {
  await page.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html', body: 'video' }));
  await open(page, 'TRONG');
  await page.getByRole('link', { name: 'Đào tạo' }).click();
  await expect(page.getByText('Chưa có bài học. Vui lòng liên hệ quản lý để thêm nội dung đào tạo.')).toBeVisible();
  const tabs = [{ title: 'Mở đầu', lessons: [{ title: 'Chào khách', youtube_url: 'https://youtu.be/abcDEF12345', description: 'Mỉm cười\nHỏi nhu cầu', faqs: [{ question: 'Khách vội thì sao?', answer: 'Tính tiền trước.' }], resources: [{ title: 'Sổ tay bán hàng', type: 'PDF', url: 'https://vi-du.test/so-tay.pdf' }] }] }, { title: 'Nâng cao', lessons: [{ title: 'Mời thêm hàng', youtube_url: '', description: '', faqs: [], resources: [] }] }];
  for (const [code, title, type, sort, x] of [['BAN', 'Quy trình bán hàng', 'Nghiệp vụ', 1, tabs], ['CA', 'Mở và khoá ca', '', 2, tabs.slice(1)]] as const) {
    await query(`INSERT INTO kiot_dao_tao (tenant_id, code, title, type, sort_order, tabs, created_by, updated_by) VALUES (9001, $1, $2, $3, $4, $5::jsonb, 'e2e', 'e2e')`, [code, title, type, sort, JSON.stringify(x)]);
  }
  await page.reload();
  const list = page.getByRole('navigation', { name: 'Bài đào tạo' }), body = page.getByRole('region', { name: 'Quy trình bán hàng' });
  await expect(list.getByRole('link')).toHaveText(['Quy trình bán hàng', 'Mở và khoá ca']);
  await expect(body).toContainText('Nghiệp vụ / 2 chủ đề');
  await expect(body.getByTitle('Chào khách')).toHaveAttribute('src', 'https://www.youtube.com/embed/abcDEF12345');
  await expect(page.frameLocator('iframe').getByText('video')).toBeVisible();
  await expect(body.locator('iframe')).toHaveCount(1);
  await expect(body).toContainText('Hỏi nhu cầu');
  await expect(page.getByText('Tính tiền trước.')).toBeHidden();
  await page.getByText('Khách vội thì sao?').click();
  await expect(page.getByText('Tính tiền trước.')).toBeVisible();
  const tai = body.getByRole('link', { name: 'Sổ tay bán hàng' });
  await expect(tai).toHaveAttribute('href', 'https://vi-du.test/so-tay.pdf');
  await expect(tai).toHaveAttribute('target', '_blank');
  await list.getByRole('link', { name: 'Mở và khoá ca' }).click();
  await expect(page.getByRole('region', { name: 'Mở và khoá ca' })).toContainText('Mời thêm hàng');
  await expect(body).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Mở và khoá ca' })).toBeVisible();
});
