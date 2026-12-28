// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:57 AM Johnny Chu - Chu Hoàng Anh] L2-SHIP — E2E tiền ship thu hộ: chủ bật ở Thiết lập, đơn có tiền ship hiện đúng ở bill in lại, chi tiết đơn và ca bán. Ô nhập trên màn bán do Lane 1 làm nên đơn được lập qua API. API + PostgreSQL thật.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { client, HANG, itemId, open, spyPrint } from './mau';

const CHU = 'chu-tien-ship@vi-du.test', tat = () => query(`UPDATE tenants SET settings = settings #- '{kiot,ship_collect}' WHERE code = 'e2e'`);
test.beforeAll(async () => {
  await tat();
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
});
test.afterAll(tat);

test('bật thu hộ tiền ship; đơn có ship: bill, chi tiết đơn, ca bán ghi riêng tiền ship, tổng đơn giữ nguyên', async ({ page, request }) => {
  const printed = await spyPrint(page);
  await open(page, 'SHIP', CHU);
  await page.goto('/#/thiet-lap/tien-ship');
  await expect(page.getByRole('radio', { name: /^Tắt/ })).toBeChecked();
  await page.getByRole('radio', { name: /^Bật/ }).check();
  await expect(page.getByRole('button', { name: 'Lưu', exact: true })).toBeDisabled();
  await page.getByLabel('Lý do đổi').fill('giao hàng nội thành');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('radio', { name: /^Bật/ })).toBeChecked();

  const goi = await client(request);
  await goi('/api/v1/kiot/ca/mo', { quay: 'SHIP', opening_cash: '500000' });
  const don = await goi('/api/v1/kiot/ban-hang', { quay: 'SHIP', lines: [{ line_key: 'a', item_id: await itemId(HANG.khan.sku), unit: 'Gói', qty: '1' }], payments: [{ method: 'TM', amount: '65000', tendered: '100000' }], ship_collect: '30000' });

  await page.goto(`/#/don-hang/${encodeURIComponent(don.sale_id)}`);
  await expect(page.getByTestId('ship-collected')).toHaveText('30.000');
  await expect(page.getByTestId('order-detail')).toContainText(/Tiền ship thu hộ \(Tiền mặt 30\.000\)/);
  await page.getByRole('button', { name: /^In lại/ }).click();
  await expect.poll(() => printed.length).toBe(1);
  expect(printed[0]!.text.replace(/\s+/g, ' ')).toMatch(/TỔNG THANH TOÁN ?35\.000.*Tiền ship thu hộ ?30\.000.*Khách trả \(gồm ship\) ?65\.000.*Tiền mặt ?65\.000.*Khách thanh toán ?100\.000.*Tiền trả lại khách ?35\.000/i);

  await page.goto('/#/ca');
  await expect(page.getByTestId('shift-revenue')).toHaveText('35.000');
  await expect(page.getByTestId('shift-ship')).toHaveText('30.000');
  await expect(page.getByTestId('shift-expected')).toHaveText('565.000');
});
