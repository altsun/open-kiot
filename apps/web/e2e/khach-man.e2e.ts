// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 01:43 PM Johnny Chu - Chu Hoàng Anh] L1-KH2 — E2E khách trên API + PostgreSQL thật: khách mới trùng SĐT dùng khách cũ, màn Khách hàng tìm không dấu, lịch sử mua, bán tiếp.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, client, confirm, itemId, open, receipt, scan, search } from './mau';

const customer = (p: Page) => p.getByRole('combobox', { name: 'Khách hàng' });
const newName = (p: Page, phone: string) => p.getByLabel(`SĐT ${phone} chưa có khách, tên khách mới`);
const saved = (quay: string) => query(`SELECT s.partner_code AS code, s.partner_name AS name, s.partner_phone AS phone FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id WHERE q.code = $1 ORDER BY s.id`, [quay]);

test('khách mới: SĐT vừa thuộc về khách khác thì báo và dùng khách cũ; SĐT của nhà cung cấp thì không dùng được', async ({ page, request }) => {
  const post = await client(request);
  await post('/api/v1/catalog/partner', { code: 'NCC-5', name: 'Công ty Năm', phone: '0900000555', kind: 'supplier' });
  await open(page, 'KHMOI');
  await scan(page, HANG.khan.barcode);
  await customer(page).fill('0900000555');
  await expect(page.getByText('Không tìm thấy khách phù hợp.')).toBeVisible();
  await page.keyboard.press('Enter');
  await newName(page, '0900000555').fill('Chị Năm');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('SĐT này thuộc khách đã lưu trữ hoặc nhà cung cấp');
  await expect(page.getByLabel('Tên KH', { exact: true })).toHaveValue('Bán cho người tiêu dùng');

  await customer(page).fill('0900000444');
  await expect(page.getByText('Không tìm thấy khách phù hợp.')).toBeVisible();
  await page.keyboard.press('Enter');
  await newName(page, '0900000444').fill('Ai đó');
  await post('/api/v1/catalog/partner', { code: 'KH-TU', name: 'Chú Tư', phone: '0900000444', kind: 'customer' }); // máy khác vừa thêm
  await page.keyboard.press('Enter');
  await expect(page.locator('.ks-customer').getByRole('status')).toContainText('SĐT 0900000444 đã thuộc khách Chú Tư (KH-TU)');
  await expect(page.getByLabel('Mã KH')).toHaveValue('KH-TU');
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  expect(await saved('KHMOI')).toEqual([{ code: 'KH-TU', name: 'Chú Tư', phone: '0900000444' }]);
  // khách đã mua: danh sách tìm hiện số đơn
  await page.keyboard.press('Enter');
  await customer(page).fill('chu tu');
  await expect(page.getByRole('option', { name: /Chú Tư/ })).toContainText('1 đơn');
});

test('màn Khách hàng: tìm không dấu và theo số, lọc cột, lịch sử mua có tổng chi và nợ, mở phiếu rồi quay lại vẫn đúng khách, bán tiếp', async ({ page, request }) => {
  const post = await client(request);
  await post('/api/v1/catalog/partner', { code: 'KH-UT', name: 'Bé Út', phone: '0911222333', kind: 'customer', address: '12 Lê Lợi', email: 'ut@vi-du.test' });
  await post('/api/v1/catalog/partner', { code: 'KH-UTEM', name: 'Út Em', phone: '0911222444', kind: 'customer' });
  const [sua, khan] = await Promise.all([HANG.sua, HANG.khan].map((x) => itemId(x.sku)));
  const sell = (item: string, unit: string, rest: object) => post('/api/v1/kiot/ban-hang', { quay: 'KHMAN', partner_code: 'KH-UT', lines: [{ line_key: 'a', item_id: item, unit, qty: '1' }], ...rest });
  const du = await sell(khan!, 'Gói', { payments: [{ method: 'TM', amount: '35000' }] });
  const no = await sell(sua!, 'Lon', { payments: [{ method: 'TM', amount: '130000' }], debt: '300000' });
  const huy = await sell(khan!, 'Gói', { payments: [{ method: 'QR', amount: '35000' }], qr_wait: true });
  await post(`/api/v1/kiot/ban-hang/${encodeURIComponent(huy.sale_id!)}/huy`, {});

  await open(page, 'KHMAN');
  await page.getByRole('link', { name: 'Khách hàng' }).click();
  const list = page.locator('.ks-orders tbody tr');
  await page.getByLabel('Tìm khách').fill('be ut');
  await expect(list).toHaveCount(1);
  await expect(list).toContainText('0911222333');
  await page.getByLabel('Tìm khách').fill('911222');
  await expect(list).toHaveCount(2);
  await page.locator('.bz-grid-filter input').first().fill('Bé');
  await expect(list).toHaveCount(1);
  for (const s of ['Bé Út', 'ut@vi-du.test', '12 Lê Lợi']) await expect(list).toContainText(s);
  await expect(list.locator('td[data-l="Số đơn"]')).toHaveText('2');
  await list.click();

  const history = page.getByRole('region', { name: 'Lịch sử đơn hàng · Bé Út' });
  await expect(page.getByTestId('c-orders')).toHaveText('3');
  await expect(page.getByTestId('c-spent')).toHaveText('465.000');
  const line = (o: Record<string, string>) => history.locator('tbody tr').filter({ hasText: o.sale_no! });
  await expect(line(no).locator('td[data-l="Ghi nợ"]')).toHaveText('300.000');
  await expect(line(du).locator('td[data-l="Ghi nợ"]')).toHaveText('');
  await expect(line(huy)).toContainText('Đã huỷ');
  await line(no).click();
  await expect(page.getByTestId('order-detail')).toContainText('430.000');
  await page.goBack();
  await expect(page.getByTestId('c-spent')).toHaveText('465.000');
  await history.getByRole('button', { name: 'Bán tiếp' }).click();
  await expect(customer(page)).toHaveValue('0911222333');
  await expect(page.getByLabel('Mã KH')).toHaveValue('KH-UT');
  await expect(search(page)).toBeFocused();
});
