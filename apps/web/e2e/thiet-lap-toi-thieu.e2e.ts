// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:12 PM Johnny Chu - Chu Hoàng Anh] P5-TT — E2E đơn tối thiểu: chủ đặt mức, quầy bán dưới mức thì thấy câu báo và giỏ còn nguyên; hạ mức thì bán được.
import { expect, test } from '@playwright/test';
import { query, salesOf } from './csdl';
import { confirm, dialog, HANG, open, receipt, row, scan } from './mau';

const CHU = 'chu-toi-thieu@vi-du.test';
test.beforeAll(async () => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
});

test('đơn tối thiểu: dưới mức thì báo số tiền cần có, giỏ còn nguyên, không có đơn; hạ mức rồi thu lại được', async ({ page, browser }) => {
  await open(page, 'QUYA', CHU);
  await page.goto('/#/thiet-lap/don-toi-thieu');
  const input = page.getByLabel('Tổng đơn tối thiểu (đồng)'), save = page.getByRole('button', { name: 'Lưu' });
  await expect(input).toHaveValue('1.000');
  await input.fill('-5');
  await expect(save).toBeDisabled();
  const quay = await (await browser.newContext()).newPage(), before = (await salesOf('QUYA')).length;
  await open(quay, 'QUYA');
  await scan(quay, HANG.ao.barcode);
  await expect(row(quay, HANG.ao.name)).toHaveCount(1);
  await quay.keyboard.press('F7');
  await expect(confirm(quay)).toBeEnabled();
  try {
    await input.fill('150000');
    await save.click();
    await expect(page.getByText('Đã lưu')).toBeVisible();
    await expect(input).toHaveValue('150.000');

    // mức vừa nâng lúc hộp tiền đang mở: máy chủ từ chối
    await confirm(quay).click();
    await expect(quay.getByRole('alert').filter({ hasText: 'Tổng thanh toán phải từ 150.000đ trở lên' }).first()).toBeVisible();
    expect(await salesOf('QUYA')).toHaveLength(before);
    await quay.keyboard.press('Escape');
    await expect(row(quay, HANG.ao.name)).toBeVisible();
    // quầy đã biết mức mới: báo sớm, F7 không mở hộp tiền
    await expect(quay.getByText('Tổng đơn phải từ 150.000đ.')).toBeVisible();
    await quay.keyboard.press('F7');
    await expect(dialog(quay)).toHaveCount(0);

    await input.fill('100.000');
    await save.click();
    await expect(page.getByText('Đã lưu')).toBeVisible();
    await quay.keyboard.press('F7'); // hỏi lại mức
    await expect(quay.getByText(/Tổng đơn phải từ/)).toHaveCount(0);
    await quay.keyboard.press('F7');
    await confirm(quay).click();
    await expect(receipt(quay)).toBeVisible();
    await expect(dialog(quay)).toBeVisible();
    expect(await salesOf('QUYA')).toHaveLength(before + 1);
    await quay.context().close();
  } finally {
    await page.goto('/#/thiet-lap/don-toi-thieu');
    await input.fill('1000');
    await save.click();
    await expect(input).toHaveValue('1.000');
  }
});

test('mức riêng của chi nhánh: quầy chi nhánh đó báo sớm và không mở hộp tiền, chi nhánh khác theo mức chung; để trống thì về mức chung', async ({ page, browser }) => {
  await open(page, 'QUYA', CHU);
  await page.goto('/#/thiet-lap/don-toi-thieu');
  const line = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'CNQ', exact: true }) }), box = dialog(page), dat = async (v: string) => {
    await line.getByRole('button', { name: 'Đổi' }).click();
    await box.getByLabel('Mức riêng (đồng)').fill(v);
    await box.getByRole('button', { name: 'Lưu' }).click();
    await expect(box).toHaveCount(0);
  };
  await expect(line).toContainText('Theo mức chung');
  try {
    await dat('120000');
    await expect(line).toContainText('120.000');
    const quay = await (await browser.newContext()).newPage(), nhac = quay.getByText('Tổng đơn phải từ 120.000đ.');
    await open(quay, 'QUYA');
    await scan(quay, HANG.ao.barcode);
    await expect(quay.getByTestId('total')).toHaveText('100.000');
    await expect(nhac).toBeVisible();
    await expect(quay.getByRole('button', { name: 'Thanh toán', exact: true })).toBeDisabled();
    await scan(quay, HANG.ao.barcode);
    await expect(quay.getByTestId('total')).toHaveText('200.000');
    await expect(nhac).toHaveCount(0);
    await quay.keyboard.press('F7');
    await expect(confirm(quay)).toBeEnabled();
    await quay.context().close();
    const khac = await (await browser.newContext()).newPage();
    await open(khac, 'TIEN');
    await scan(khac, HANG.ao.barcode);
    await expect(khac.getByTestId('total')).toHaveText('100.000');
    await expect(khac.getByText(/Tổng đơn phải từ/)).toHaveCount(0);
    await khac.context().close();
    await dat('');
    await expect(line).toContainText('Theo mức chung');
  } finally { await query('DELETE FROM kiot_toi_thieu_chi_nhanh'); }
});

test('người chỉ có quyền xem thấy mức mà không sửa được', async ({ page }) => {
  await open(page, 'QUYA', 'quan-ly@vi-du.test');
  await page.goto('/#/thiet-lap/don-toi-thieu');
  await expect(page.getByLabel('Tổng đơn tối thiểu (đồng)')).toHaveAttribute('readonly', '');
  await expect(page.getByRole('button', { name: 'Lưu' })).toHaveCount(0);
});
