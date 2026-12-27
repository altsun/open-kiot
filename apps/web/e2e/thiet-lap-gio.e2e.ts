// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:42 PM Johnny Chu - Chu Hoàng Anh] P5-KG — E2E khung giờ bán: chủ đặt khung đã đóng, quầy bấm thu tiền thì thấy giờ bán và giỏ còn nguyên; mở lại thì bán được.
import { expect, test } from '@playwright/test';
import { query, salesOf } from './csdl';
import { confirm, dialog, HANG, open, receipt, row, scan } from './mau';

const CHU = 'chu-khung-gio@vi-du.test';
test.beforeAll(async () => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
});
test.afterAll(async () => { await query(`DELETE FROM kiot_khung_gio WHERE chi_nhanh = 'CNQ'`); });
/** Giờ Việt Nam cách bây giờ `h` tiếng. */
const later = (h: number) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(Date.now() + h * 3600_000));

test('khung giờ bán: ngoài giờ thì báo giờ bán, giỏ còn nguyên, không có đơn; về mặc định rồi thu lại được', async ({ page, browser }) => {
  await open(page, 'QUYA', CHU);
  await page.goto('/#/thiet-lap/khung-gio');
  const line = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'CNQ', exact: true }) }), box = dialog(page), save = box.getByRole('button', { name: 'Lưu' });
  const mo = later(2), dong = later(3), dat = async (a: string, b: string) => {
    await line.getByRole('button', { name: 'Đổi' }).click();
    await box.getByLabel('Giờ mở').fill(a); await box.getByLabel('Giờ đóng').fill(b);
  };
  await expect(line).toContainText('06:3022:15Mặc định');
  await dat('25:00', dong);
  await expect(save).toBeDisabled();
  await box.getByLabel('Giờ mở').fill(mo);
  await page.screenshot({ path: 'output/e2e/thiet-lap-khung-gio.png' });
  await save.click();
  await expect(line).toContainText(`${mo}${dong}Đặt riêng`);

  const quay = await (await browser.newContext()).newPage(), before = (await salesOf('QUYA')).length;
  await open(quay, 'QUYA');
  await scan(quay, HANG.ao.barcode);
  await quay.keyboard.press('F7');
  await confirm(quay).click();
  await expect(quay.getByRole('alert').filter({ hasText: 'Ngoài giờ bán hàng' }).first()).toContainText(`Cửa hàng bán từ ${mo} đến ${dong}`);
  await quay.screenshot({ path: 'output/e2e/ngoai-gio-ban.png' });
  expect(await salesOf('QUYA')).toHaveLength(before);
  await quay.keyboard.press('Escape');
  await expect(row(quay, HANG.ao.name)).toBeVisible();

  await dat('', '');
  await save.click();
  await expect(line).toContainText('Mặc định');
  await quay.keyboard.press('F7');
  await confirm(quay).click();
  await expect(receipt(quay)).toBeVisible();
  expect(await salesOf('QUYA')).toHaveLength(before + 1);
  await quay.context().close();
});
