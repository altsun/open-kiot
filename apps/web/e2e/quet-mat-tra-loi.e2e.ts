// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 07:18 PM Johnny Chu - Chu Hoàng Anh] MM-7 — quét hai lần mà một lần tìm không có trả lời (máy chủ tải nặng, đứt mạng thoáng qua): trước đây món đó rơi khỏi giỏ, chỉ còn một câu báo lỗi chung.
import { expect, test } from '@playwright/test';
import { HANG, open, row, scan } from './mau';

const TIM = /\/api\/v1\/kiot\/ban-hang\/hang\?/;

test('lần tìm đầu không có trả lời: máy hỏi lại, quét hai lần vẫn đủ hai món', async ({ page }) => {
  await open(page, 'QUETMAT');
  let n = 0;
  await page.route(TIM, (r) => (n++ === 0 ? r.abort('timedout') : r.continue()));
  await scan(page, HANG.khan.barcode, HANG.khan.barcode);
  await expect(page.getByTestId('total')).toContainText('70.000');
  await expect(page.getByTestId('scan-failed')).toHaveCount(0);
});

test('máy chủ vẫn không trả lời: nêu đúng mã chưa vào giỏ, quét mã khác câu báo vẫn còn, quét lại được thì hết', async ({ page }) => {
  await open(page, 'QUETMAT');
  await page.route(TIM, (r) => (new URL(r.request().url()).searchParams.get('q') === HANG.khan.barcode ? r.abort('timedout') : r.continue()));
  await scan(page, HANG.khan.barcode, HANG.sua.barcode);
  const bao = page.getByTestId('scan-failed');
  await expect(bao).toContainText(HANG.khan.barcode);
  await expect(row(page, HANG.sua.name)).toHaveCount(1);
  await expect(bao).toContainText(HANG.khan.barcode);
  await page.unroute(TIM);
  await scan(page, HANG.khan.barcode);
  await expect(row(page, HANG.khan.name)).toHaveCount(1);
  await expect(bao).toHaveCount(0);
});
