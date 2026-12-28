// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 04:17 AM Johnny Chu - Chu Hoàng Anh] L1-BANG-KM — E2E bảng khuyến mại: giá, tồn, chương trình không áp ẩn sẵn, quà đang chọn vừa hết tồn; trên API + PostgreSQL thật.
import { expect, test, type Page } from '@playwright/test';
import { query, salesOf } from './csdl';
import { HANG_RIENG, client, confirm, dialog, itemId, open, receipt, row, scan } from './mau';

const YEM = HANG_RIENG.BANGKM_1, KEP = HANG_RIENG.BANGKM_2;
const table = (p: Page) => p.getByTestId('promo-table'), go = (p: Page) => dialog(p).getByRole('button', { name: 'Tiến hành thanh toán' });
const o = (p: Page, ten: string) => table(p).locator('tbody tr').filter({ hasText: ten });
let xong: (() => Promise<unknown>)[] = [];
test.afterEach(async () => { for (const f of xong) await f(); xong = []; });

test('bảng khuyến mại: phần trăm giảm, giá, tồn quà; chương trình không áp ẩn sẵn, bấm xem mới hiện lý do; quà đang chọn vừa hết tồn thì phải bỏ mới thu tiền được', async ({ page, request }) => {
  const post = await client(request), yem = await itemId(YEM.sku), kep = await itemId(KEP.sku);
  const km = async (code: string, name: string, kind: string, rules: object[], more: object = {}) => { const p = await post('/api/v1/kiot/khuyen-mai', { code, name, kind, rules, active: true, allow_stack: true, ...more }); xong.push(() => post(`/api/v1/kiot/khuyen-mai/${p.id}/luu-tru`, {})); };
  await km('BANGA', 'Yếm giảm 30%', 'percent', [{ type: 'percent', item_id: yem, pct: '30' }]);
  await km('BANGB', 'Mua yếm tặng kẹp', 'buy_get', [{ type: 'buy_get', buy: [{ item_id: yem, qty: '1' }], gifts: [{ item_id: kep, qty: 1 }] }]);
  await km('BANGC', 'Yếm đơn to', 'percent', [{ type: 'percent', item_id: yem, pct: '50' }], { options: { min_order_total: '1000000' } });
  await open(page, 'BANGKM');
  await scan(page, YEM.barcode, YEM.barcode);
  await expect(page.getByTestId('total')).toHaveText('140.000');
  await page.keyboard.press('F7');
  await expect(o(page, 'Yếm giảm 30%').locator('td')).toHaveText(['', 'GIẢM 30%', YEM.sku, /Yếm ăn silicon/, 'Cái', '', '', '100.000', '70.000', '2']);
  await expect(o(page, 'Mua yếm tặng kẹp').locator('td')).toHaveText(['', 'TẶNG 2', KEP.sku, /Kẹp tóc nơ/, 'Cái', '2', '20', '0', '', '']);
  await expect(o(page, 'Yếm đơn to')).toHaveCount(0);
  const them = table(page).getByRole('button', { name: /chương trình không áp/ });
  await expect(them).toHaveText(/^Xem \d+ chương trình không áp$/);
  await them.click();
  await expect(o(page, 'Yếm đơn to')).toContainText('tổng đơn chưa đủ 1.000.000');
  await expect(o(page, 'Yếm đơn to')).toContainText('KHÔNG ÁP');
  await expect(o(page, 'Yếm đơn to').getByRole('checkbox')).toHaveCount(0);
  await page.getByLabel('Lọc khuyến mãi').fill('don to');
  await expect(table(page).locator('tbody tr')).toHaveCount(1);
  await page.getByLabel('Lọc khuyến mãi').fill('');
  await expect(them).toHaveText(/^Ẩn \d+ chương trình không áp$/);
  await them.click();
  await expect(o(page, 'Yếm đơn to')).toHaveCount(0);

  await o(page, 'Mua yếm tặng kẹp').click();
  await expect(o(page, 'Mua yếm tặng kẹp').locator('td').last()).toHaveText('2');
  await expect(go(page)).toBeEnabled();
  await dialog(page).getByRole('button', { name: 'Đóng' }).last().click();
  await expect(page.getByTestId('promo-gift')).toHaveCount(1);

  await query("UPDATE kiot_stock_balance SET qty_base = 0 WHERE item_id = $1 AND kho = 'KE2E'", [kep]);
  await row(page, YEM.name).getByRole('button', { name: /^Tăng/ }).click();
  await expect(page.getByTestId('total')).toHaveText('210.000');
  await expect(page.getByTestId('promo-gift')).toHaveCount(0);
  await page.keyboard.press('F7');
  const kepRow = o(page, 'Mua yếm tặng kẹp');
  await expect(kepRow).toContainText('HẾT TỒN');
  await expect(kepRow.getByRole('checkbox')).toBeChecked();
  await expect(table(page).getByRole('alert')).toContainText('quà hết tồn thì bỏ chọn');
  await expect(go(page)).toBeDisabled();
  await kepRow.click();
  await expect(kepRow.getByRole('checkbox')).not.toBeChecked();
  await expect(table(page).getByRole('alert')).toHaveCount(0);
  await expect(go(page)).toBeEnabled();
  await go(page).click();
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  expect(await salesOf('BANGKM')).toMatchObject([{ total: '210000.00' }]);
});
