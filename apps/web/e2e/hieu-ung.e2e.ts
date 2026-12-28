// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:48 AM Johnny Chu - Chu Hoàng Anh] L2-HIEU-UNG — E2E hiệu ứng động ở màn bán: giao diện mặc định không có nút; giao diện theo dịp thì bật, tắt được, máy nhớ, không cản thao tác bán.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { confirm, dialog, HANG, open, receipt, row, scan } from './mau';

const xoa = () => query("DELETE FROM kiot_thong_tin_in WHERE tenant_id = (SELECT id FROM tenants WHERE code = 'e2e')");
test.beforeAll(xoa);
test.afterAll(xoa);
const doi = async (p: Page, ten: string, khoa: string) => {
  await p.goto('/#/thiet-lap/giao-dien');
  await p.getByRole('button', { name: new RegExp(`^${ten}`) }).click();
  await dialog(p).getByRole('button', { name: 'Đổi giao diện' }).click();
  await expect(p.locator('.ks')).toHaveAttribute('data-giao-dien', khoa);
  await p.goto('/#/ban-hang');
};

test('Noel, Tết, Ngày Văn hoá: bật sẵn, tắt thì gỡ hẳn và máy nhớ; lớp hình không cản bấm, quét, thu tiền', async ({ page }) => {
  await open(page, 'HIEUUNG');
  const hinh = page.locator('[data-hieu-ung]'), bat = page.getByRole('button', { name: 'Hiệu ứng: Bật' }), tat = page.getByRole('button', { name: 'Hiệu ứng: Tắt' });
  await expect(bat.or(tat)).toHaveCount(0);
  await expect(hinh).toHaveCount(0);
  await doi(page, 'Noel', 'noel');
  await expect(hinh).toHaveAttribute('data-hieu-ung', 'noel');
  await scan(page, HANG.khan.barcode);
  await page.getByRole('button', { name: `Tăng ${HANG.khan.name}` }).click(); // lớp hình không nhận chuột
  await expect(page.getByLabel(`Số lượng ${HANG.khan.name}`)).toHaveValue('2');
  await page.screenshot({ path: 'output/e2e-hieu-ung-noel.png' });
  await bat.click();
  await expect(hinh).toHaveCount(0);
  await expect(tat).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(tat).toBeVisible();
  await expect(hinh).toHaveCount(0);
  await tat.click();
  await expect(hinh).toBeAttached();
  await expect(row(page, HANG.khan.name)).toHaveCount(1);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  await page.keyboard.press('Enter');
  for (const [ten, khoa, lop] of [['Tết Âm lịch', 'tet_am_lich', 'tet'], ['Ngày Văn hoá', 'van_hoa_viet_nam', 'van-hoa']] as const) {
    await doi(page, ten, khoa);
    await expect(hinh).toHaveAttribute('data-hieu-ung', lop);
    await page.screenshot({ path: `output/e2e-hieu-ung-${lop}.png` });
  }
});

test('máy đặt giảm chuyển động: chưa chọn thì tắt sẵn', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await open(page, 'HIEUUNG');
  await expect(page.getByRole('button', { name: 'Hiệu ứng: Tắt' })).toBeVisible();
  await expect(page.locator('[data-hieu-ung]')).toHaveCount(0);
  await page.close();
});
