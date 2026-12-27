// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:37 PM Johnny Chu - Chu Hoàng Anh] L1-IN-BILL — E2E lệnh in sau bán khi bill tải chậm, đọc đơn hỏng, máy in lỗi: đóng hộp sớm vẫn in đúng một bản của đúng đơn. API + PostgreSQL thật.
import { expect, test, type Page } from '@playwright/test';
import { salesOf } from './csdl';
import { HANG, confirm, open, receipt, row, scan, search, spyPrint } from './mau';

async function ban(p: Page, code: string) {
  await scan(p, code);
  await p.keyboard.press('F7');
  await expect(confirm(p)).toBeEnabled();
  await p.keyboard.press('Enter');
  await expect(receipt(p)).toBeVisible();
}
const loi = (p: Page) => p.getByRole('alert').filter({ hasText: 'Chưa in được bill' });
/** Đường đọc lại một đơn (kiot.sale.get), không phải danh sách. */
const DON = /\/api\/v1\/kiot\/ban-hang\/kiot[^/?]*$/;

test('bấm P rồi Enter khi bill còn đang tải: đơn mới mở ngay, bill của đơn trước vẫn in đúng một bản, đơn sau không bị in theo', async ({ page }) => {
  const printed = await spyPrint(page), tha: (() => void)[] = [];
  await open(page, 'INBILL');
  await page.route(DON, async (r) => { if (r.request().method() === 'GET') await new Promise<void>((x) => { tha.push(x); }); await r.continue(); });
  await ban(page, HANG.khan.barcode);
  await page.keyboard.press('p');
  await page.keyboard.press('p');
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toHaveCount(0);
  await ban(page, HANG.binh.barcode); // đơn kế tiếp chốt xong khi bill đơn trước vẫn chưa về
  await expect.poll(() => tha.length).toBe(2);
  expect(printed).toHaveLength(0);
  tha.forEach((f) => f());
  await expect.poll(() => printed.length).toBe(1);
  await expect(page.getByTestId('bill-preview')).toContainText(HANG.binh.name);
  const [a, b] = await salesOf('INBILL');
  expect(printed[0]!.text).toContain(String(a!.sale_no));
  expect(printed[0]!.text).toContain(HANG.khan.name);
  expect(printed[0]!.text).not.toContain(HANG.binh.name);
  await page.keyboard.press('p');
  await expect.poll(() => printed.length).toBe(2);
  expect(printed[1]!.text).toContain(String(b!.sale_no));
  await page.keyboard.press('Enter');
  await expect(search(page)).toBeFocused();
  await expect(loi(page)).toHaveCount(0);
  expect(printed).toHaveLength(2);
});

test('không đọc lại được đơn thì in từ biên nhận; máy in lỗi thì báo đúng số đơn ở màn bán, vẫn bán tiếp được, In lại thì hết báo', async ({ page }) => {
  const printed = await spyPrint(page);
  await page.addInitScript(() => {
    const that = window.print;
    window.print = function print(this: Window) { const t = window.top as unknown as { hongIn?: number }; if (t.hongIn) { t.hongIn--; throw new Error('may in'); } that.call(this ?? window); };
  });
  await open(page, 'INBILL');
  await page.route(DON, (r) => (r.request().method() === 'GET' ? r.abort('connectionreset') : r.continue()));
  await page.evaluate(() => { (window as unknown as { hongIn: number }).hongIn = 1; });
  await ban(page, HANG.khan.barcode);
  await page.keyboard.press('p');
  await page.keyboard.press('Enter');
  const no = String((await salesOf('INBILL')).at(-1)!.sale_no);
  await expect(loi(page)).toContainText(`Chưa in được bill của đơn ${no}.`);
  await expect(page.locator('iframe[data-bill]')).toHaveCount(0);
  await expect(receipt(page)).toHaveCount(0);
  await scan(page, HANG.binh.barcode); // báo lỗi không chặn đơn kế tiếp
  await expect(row(page, HANG.binh.name)).toBeVisible();
  expect(printed).toHaveLength(0);
  await loi(page).getByRole('button', { name: 'In lại bill' }).click();
  await expect.poll(() => printed.length).toBe(1);
  expect(printed[0]!.text).toContain(no);
  expect(printed[0]!.text).toContain(HANG.khan.name);
  await expect(loi(page)).toHaveCount(0);
  await expect(row(page, HANG.binh.name)).toBeVisible();
});
