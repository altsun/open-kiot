// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:36 PM Johnny Chu - Chu Hoàng Anh] L1-PHIEN — E2E phiên đăng nhập trên API thật: vé truy cập hết hạn giữa ca (30 phút) thì làm mới âm thầm, kể cả khi nhiều lần gọi hết hạn cùng lúc hoặc hai cửa sổ cùng làm mới.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { HANG, open, row, scan, search, signIn } from './mau';

/** Vé mà trang đang giữ coi như hết hạn: máy chủ thật từ chối (401), vé cấp sau đó vẫn dùng được. */
async function hetHan(ctx: BrowserContext) {
  const cu = new Set<string>();
  let dang = false, tuChoi = 0, lamMoi = 0;
  await ctx.route('**/api/v1/**', async (r) => {
    const h = r.request().headers(), ve = h.authorization;
    if (r.request().url().endsWith('/auth/refresh')) { lamMoi++; return r.continue(); }
    if (ve && !dang) cu.add(ve);
    if (ve && dang && cu.has(ve)) { tuChoi++; return r.continue({ headers: { ...h, authorization: `${ve}x` } }); }
    return r.continue();
  });
  return { batDau: () => { dang = true; }, dem: () => ({ tuChoi, lamMoi }) };
}
const manKhach = async (p: Page) => {
  await p.getByRole('link', { name: 'Khách hàng' }).click();
  await expect(p.getByRole('combobox', { name: 'Quầy', exact: true })).toHaveValue('TRONG');
};

test('vé hết hạn khi mở màn khác: các lần gọi cùng lúc chỉ làm mới một lần, thu ngân không bị đăng xuất', async ({ page, context }) => {
  const ve = await hetHan(context);
  await open(page, 'TRONG');
  const truoc = ve.dem().lamMoi;
  ve.batDau();
  await manKhach(page);
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  expect(ve.dem().tuChoi).toBeGreaterThan(1);
  expect(ve.dem().lamMoi).toBe(truoc + 1);
  await page.reload(); // phiên ở máy chủ còn sống: tải lại vẫn vào thẳng
  await expect(page.getByRole('combobox', { name: 'Quầy', exact: true })).toHaveValue('TRONG');
});

test('hai cửa sổ cùng hết vé: lần lượt làm mới, không cửa sổ nào bị đăng xuất', async ({ page, context }) => {
  const ve = await hetHan(context);
  await open(page, 'TRONG');
  const hai = await context.newPage();
  await hai.goto('/#/don-hang');
  await expect(hai.getByRole('combobox', { name: 'Quầy', exact: true })).toHaveValue('TRONG');
  ve.batDau();
  await Promise.all([manKhach(page), manKhach(hai)]);
  for (const p of [page, hai]) {
    await p.reload();
    await expect(p.getByRole('combobox', { name: 'Quầy', exact: true })).toHaveValue('TRONG');
  }
});

test('đăng xuất sau khi vé hết hạn vẫn thoát được và đóng phiên ở máy chủ', async ({ page, context }) => {
  const ve = await hetHan(context);
  await open(page, 'TRONG');
  await expect(search(page)).toBeFocused();
  ve.batDau();
  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(page.locator('input[type="password"]')).toBeVisible();
  await page.reload();
  await expect(page.locator('input[type="password"]')).toBeVisible();
});

test('phiên bị đóng giữa ca: về màn đăng nhập; đăng nhập lại thì nhật ký có lý do và việc đang làm', async ({ page, context }) => {
  const ve = await hetHan(context);
  await open(page, 'QUYA');
  await scan(page, HANG.ao.barcode);
  await expect(row(page, HANG.ao.name)).toBeVisible();
  ve.batDau();
  await context.clearCookies(); // trình duyệt không còn giữ phiên: máy chủ thật từ chối làm mới
  await page.getByRole('link', { name: 'Đơn hàng' }).click();
  await expect(page.locator('input[type="password"]')).toBeVisible();
  await page.reload();
  const sent = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/api/v1/kiot/nhat-ky') && (r.request().postData() ?? '').includes('signed_out'));
  await signIn(page);
  expect((await sent).status()).toBe(200);
  await expect(row(page, HANG.ao.name)).toBeVisible(); // giỏ còn nguyên
  await page.goto('/#/thiet-lap/nhat-ky');
  await expect(page.getByRole('table', { name: 'Nhật ký chi tiết' }).getByRole('row').filter({ hasText: 'Bị đưa về màn đăng nhập' }).first()).toContainText('trình duyệt không còn giữ phiên');
});
