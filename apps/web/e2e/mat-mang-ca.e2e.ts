// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 08:09 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-3 — E2E chốt ca khi máy còn đơn mất mạng chưa gửi (POS-UIB-079, POS-UIB-080). Cần máy chủ của #310, #311.
import { expect, test, type Page } from '@playwright/test';
import { query, salesOf } from './csdl';
import { HANG, client, confirm, receipt, scan } from './mau';
import { DON, congTac, dai, sanSang } from './mat-mang-mau';

test.beforeAll(async ({ request }) => { await congTac(request, true); });
test.afterAll(async ({ request }) => { await congTac(request, false); });

const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const cua = (p: Page) => p.getByTestId('shift-owed');
const ca = () => query(`SELECT c.id::text AS id, c.status, c.note, c.report->'offline_pending' AS khai FROM kiot_ca c JOIN kiot_quay q ON q.id = c.quay_id WHERE q.code = 'MATCA' ORDER BY c.id`);
/** Ca đã chốt mà đơn gửi muộn thuộc về; trống = đơn nằm trong ca lúc còn mở. */
const caMuon = async () => (await query(`SELECT m.late_ca_id::text AS ca FROM kiot_don_mat_mang m JOIN kiot_sale s ON s.id = m.sale_id JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'MATCA' ORDER BY s.id`)).map((x) => x.ca);

test('chốt ca khi còn đơn mất mạng: gửi bù ngay thì đơn vào ca; vẫn chốt thì phải ghi lý do, biên bản giữ số đơn và tổng, đơn gửi sau vẫn thuộc ca lúc bán', async ({ page, context, request }) => {
  await (await client(request))('/api/v1/kiot/ca/mo', { quay: 'MATCA', opening_cash: '0' });
  await sanSang(page, 'MATCA');
  const banDut = async () => {
    await context.setOffline(true);
    await scan(page, HANG.khan.barcode);
    await expect(page.getByTestId('total')).toContainText('35.000');
    await page.keyboard.press('F7');
    await expect(confirm(page)).toBeEnabled();
    await page.keyboard.press('Enter');
    await expect(receipt(page)).toBeVisible();
    await page.keyboard.press('Enter');
    await context.route(DON, (r) => r.abort('connectionreset'));
    await context.setOffline(false);
    await page.goto('/#/ca');
    await expect(cua(page)).toContainText('Còn 1 đơn bán lúc mất mạng chưa gửi (tổng 35.000)', { timeout: 20_000 });
  };

  await banDut();
  await context.unroute(DON);
  await cua(page).getByRole('button', { name: 'Gửi bù ngay', exact: true }).click();
  await expect(cua(page)).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByTestId('shift-orders')).toHaveText('1');
  await expect(page.getByTestId('shift-cash')).toHaveText('35.000');
  expect(await salesOf('MATCA')).toHaveLength(1);

  await page.goto('/#/ban-hang');
  await expect(page.getByTestId('shift')).toHaveValue(/^(Sáng|Chiều)$/);
  await banDut();
  await page.getByLabel('Tiền lẻ khác').fill('70000');
  await btn(page, 'Vẫn chốt ca').click();
  await expect(page.getByRole('alert').filter({ hasText: 'ghi lý do vẫn chốt (từ 3 ký tự)' })).toBeVisible();
  expect(await ca()).toMatchObject([{ status: 'open' }]);
  await page.getByLabel('Lý do vẫn chốt (bắt buộc)').fill('mai gửi');
  await btn(page, 'Vẫn chốt ca').click();
  await expect(page.getByTestId('shift-done')).toContainText('Còn 1 đơn mất mạng chưa gửi (35.000): mai gửi');
  const [cu] = await ca();
  expect(cu).toMatchObject({ status: 'closed', khai: { count: 1, total: '35000', reason: 'mai gửi' } });

  await context.unroute(DON);
  await page.goto('/#/ban-hang');
  await expect.poll(async () => (await salesOf('MATCA')).length, { timeout: 30_000 }).toBe(2);
  expect(await caMuon()).toEqual([null, cu!.id]);
  await expect(dai(page)).toHaveCount(0, { timeout: 20_000 });
});
