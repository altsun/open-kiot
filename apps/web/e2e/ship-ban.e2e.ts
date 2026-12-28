// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 05:13 PM Johnny Chu - Chu Hoàng Anh] L1-TIEN-SHIP — E2E ô tiền ship khách trả ở màn bán: tắt thì khung thanh toán như cũ; bật thì cộng vào Khách phải trả, không vào tổng đơn, chặn QR.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, confirm, dialog, open, receipt, scan, spy } from './mau';

const tat = () => query("UPDATE tenants SET settings = settings #- '{kiot,ship_collect}' WHERE code = 'e2e'");
const bat = () => query("UPDATE tenants SET settings = jsonb_set(settings, '{kiot,ship_collect}', '\"on\"') WHERE code = 'e2e'");
const o = (p: Page) => p.getByLabel('Tiền ship khách trả'), tong = (p: Page) => p.getByTestId('total');
const don = () => query("SELECT s.total::text AS total, s.paid_total::text AS paid, (SELECT string_agg(x.method_code || ':' || x.amount, ',' ORDER BY x.seq) FROM kiot_sale_ship x WHERE x.sale_id = s.id) AS ship FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'SHIPTHU' ORDER BY s.id");
test.beforeAll(tat);
test.afterAll(tat);

test('cửa hàng chưa bật thu hộ: không có ô tiền ship, đơn gửi đi không mang tiền ship', async ({ page }) => {
  const sent = spy(page);
  await open(page, 'SHIPTHU');
  await scan(page, HANG.khan.barcode);
  await expect(tong(page)).toHaveText('35.000');
  await expect(o(page)).toHaveCount(0);
  await expect(page.getByLabel('Thanh toán', { exact: true })).not.toContainText(/ship/i);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  await expect(page.getByTestId('receipt-ship')).toHaveCount(0);
  expect(JSON.parse(sent[0]!.body)).not.toHaveProperty('ship_collect');
});

test('bật thu hộ: ship cộng vào Khách phải trả, không vào tổng đơn; chặn QR; tiền thối tính cả ship; chia tiền thu đủ ship', async ({ page }) => {
  await bat();
  await open(page, 'SHIPTHU');
  await scan(page, HANG.khan.barcode);
  await expect(tong(page)).toHaveText('35.000');
  await o(page).fill('30000');
  await expect(tong(page)).toHaveText('65.000');
  await expect(o(page)).toHaveValue('30.000');
  await page.reload();
  await expect(tong(page)).toHaveText('65.000'); // giữ cùng hoá đơn
  await page.getByLabel('Hình thức TT').selectOption('QR');
  await page.getByRole('button', { name: 'Thanh toán', exact: true }).click();
  await expect(page.getByText('QR chờ tiền không thu được ship')).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  await page.keyboard.press('F7');
  await page.getByLabel('Khách đưa').fill('100000');
  await expect(page.getByTestId('change')).toHaveText('35.000');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('receipt-total')).toHaveText('35.000');
  await expect(page.getByTestId('receipt-ship')).toHaveText('30.000');
  await expect(page.getByTestId('receipt-tendered')).toHaveText('100.000');
  await expect(page.getByTestId('receipt-change')).toHaveText('35.000');
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toHaveCount(0);
  await expect(o(page)).toHaveValue(''); // hoá đơn mới không mang ship của đơn trước

  await scan(page, HANG.khan.barcode);
  await o(page).fill('20.000');
  await page.keyboard.press('F9');
  const the = dialog(page).getByLabel('Số tiền Quẹt thẻ');
  await expect(the).toHaveValue('55.000');
  await dialog(page).getByRole('checkbox', { name: 'Tiền mặt' }).check();
  await dialog(page).getByLabel('Số tiền Tiền mặt').fill('15000');
  await expect(the).toHaveValue('40.000');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('receipt-ship')).toHaveText('20.000');
  expect((await don()).slice(-2)).toEqual([{ total: '35000.00', paid: '35000.00', ship: 'TM:30000.00' }, { total: '35000.00', paid: '35000.00', ship: 'TM:15000.00,POS:5000.00' }]);
});
