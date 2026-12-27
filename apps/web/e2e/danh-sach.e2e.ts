// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:43 PM Johnny Chu - Chu Hoàng Anh] L1-QR — E2E màn Đơn hàng với đủ loại đơn (thu đủ, ghi nợ, chờ QR, đã huỷ): cột đã thu và nợ, lọc trạng thái, lọc cột, dòng cộng, để trống ngày, làm mới, chi tiết, bán tiếp. Đơn lập qua API thật.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, KHACH, MAT_KHAU, dialog, open } from './mau';

let n = 0;
async function client(request: APIRequestContext) {
  const login = await request.post('/api/v1/auth/login', { data: { email: 'quan-ly@vi-du.test', password: MAT_KHAU, tenantCode: 'e2e', refreshTransport: 'body' } });
  const token = (await login.json()).data.accessToken as string;
  return async (path: string, data: object) => {
    const r = await request.post(path, { data, headers: { authorization: `Bearer ${token}`, 'idempotency-key': `e2e-ds-${++n}` } });
    if (!r.ok()) throw new Error(`${path}: ${r.status()} ${await r.text()}`);
    return (await r.json()).data as Record<string, string>;
  };
}
const itemId = async (sku: string) => String((await query('SELECT id FROM cc_items WHERE code = $1', [sku]))[0]!.id);
const line = (p: Page, no: string) => p.locator('.ks-orders tbody tr').filter({ hasText: no });
const cell = (p: Page, no: string, header: string) => line(p, no).locator(`td[data-l="${header}"]`);

test('danh sách đơn: đã thu và nợ theo từng loại đơn, lọc trạng thái, lọc cột, dòng cộng, để trống ngày, làm mới, chi tiết, bán tiếp', async ({ page, request }) => {
  const post = await client(request);
  const [sua, ta, khan] = await Promise.all([HANG.sua, HANG.ta, HANG.khan].map((x) => itemId(x.sku)));
  const sell = (item: string, unit: string, rest: object) => post('/api/v1/kiot/ban-hang', { quay: 'DSACH', lines: [{ line_key: 'a', item_id: item, unit, qty: '1' }], ...rest });
  const du = await sell(khan!, 'Gói', { payments: [{ method: 'TM', amount: '20000', tendered: '20000' }, { method: 'CK', amount: '15000' }] });
  const no = await sell(sua!, 'Lon', { payments: [{ method: 'TM', amount: '130000' }], debt: '300000', partner_code: KHACH.code });
  const cho = await sell(ta!, 'Gói', { payments: [{ method: 'TM', amount: '15000' }, { method: 'QR', amount: '200000' }], qr_wait: true });
  const huy = await sell(ta!, 'Gói', { payments: [{ method: 'TM', amount: '15000' }, { method: 'QR', amount: '200000' }], qr_wait: true });
  await post(`/api/v1/kiot/ban-hang/${encodeURIComponent(huy.sale_id!)}/huy`, {});
  const cu = await sell(khan!, 'Gói', { payments: [{ method: 'TM', amount: '35000' }] });
  await query(`UPDATE kiot_sale SET business_date = business_date - 40 WHERE doc_ref = $1`, [cu.sale_id]);

  await open(page, 'DSACH');
  await page.getByRole('link', { name: 'Đơn hàng' }).click();
  await expect(page.locator('.ks-orders')).toContainText('4 đơn');
  // Đã thu: trừ phần ghi nợ, phần QR chưa về; đơn huỷ = 0
  for (const [o, paid, debt] of [[du, '35.000', '0'], [no, '130.000', '300.000'], [cho, '15.000', '200.000'], [huy, '0', '0']] as const) {
    await expect(cell(page, o.sale_no!, 'Đã thu')).toHaveText(paid);
    await expect(cell(page, o.sale_no!, 'Nợ')).toHaveText(debt);
  }
  await expect(page.getByTestId('orders-total')).toHaveText('895.000');
  await expect(page.getByTestId('orders-paid')).toHaveText('180.000');
  await expect(page.getByTestId('orders-unpaid')).toHaveText('500.000');
  // lọc trạng thái
  const state = page.getByLabel('Trạng thái');
  for (const [pick, want] of [['completed', [du, no]], ['awaiting_payment', [cho]], ['cancelled', [huy]]] as const) {
    await state.selectOption(pick);
    await expect(page.locator('.ks-orders')).toContainText(`${want.length} đơn`);
    for (const o of want) await expect(line(page, o.sale_no!)).toBeVisible();
  }
  await state.selectOption('');
  await expect(line(page, du.sale_no!)).toBeVisible();
  // lọc cột: dòng cộng chỉ cộng dòng đang lọc
  await page.locator('.ks-orders .bz-grid-filter input').nth(2).fill('hoa');
  await expect(page.getByTestId('orders-total')).toHaveText('430.000');
  await expect(page.getByTestId('orders-unpaid')).toHaveText('300.000');
  await page.locator('.ks-orders .bz-grid-filter input').nth(2).fill('');
  // làm mới: đơn vừa bán ở nơi khác chỉ hiện sau khi bấm
  const moi = await sell(khan!, 'Gói', { payments: [{ method: 'TM', amount: '35000' }] });
  await expect(line(page, moi.sale_no!)).toHaveCount(0);
  await page.getByRole('button', { name: 'Làm mới' }).click();
  await expect(line(page, moi.sale_no!)).toBeVisible();
  // khoảng ngày: đơn cũ không nằm trong hôm nay; để trống ngày đầu thì thấy
  await expect(line(page, cu.sale_no!)).toHaveCount(0);
  await page.locator('.ks-filters .bz-date input').first().fill('');
  await page.keyboard.press('Tab');
  await expect(line(page, cu.sale_no!)).toBeVisible();
  await expect(line(page, moi.sale_no!)).toBeVisible();
  // chi tiết: tiền hàng / thuế, tổng, từng hình thức
  await line(page, du.sale_no!).click();
  const d = page.getByTestId('order-detail');
  for (const x of ['32.407 / 2.593', '35.000', 'Tiền mặt20.000', 'Chuyển khoản15.000']) await expect(d).toContainText(x);
  await dialog(page).getByRole('button', { name: 'Đóng', exact: true }).last().click();
  // bán tiếp: chỉ đơn có SĐT
  await expect(line(page, du.sale_no!).getByRole('button', { name: /^Bán tiếp/ })).toHaveCount(0);
  await line(page, no.sale_no!).getByRole('button', { name: `Bán tiếp cho ${KHACH.name}` }).click();
  await expect(page.getByLabel('Mã KH')).toHaveValue(KHACH.code);
  await expect(page.getByLabel('Tên KH')).toHaveValue(KHACH.name);
  await expect(page).toHaveURL(/#\/ban-hang$/);
});
