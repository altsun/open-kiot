// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-30 06:08 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-3, MM-5, MM-6 — E2E bán khi mất mạng: IndexedDB thật của trình duyệt, API + PostgreSQL thật. Cần máy chủ của các PR #305, #308, #310, #311.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { paymentsOf, salesOf } from './csdl';
import { HANG, MAT_KHAU, confirm, loseReplies, open, receipt, row, scan, search } from './mau';

const DON = /\/api\/v1\/kiot\/ban-mat-mang\/don$/;
async function congTac(request: APIRequestContext, on: boolean) {
  const d = (await (await request.post('/api/v1/auth/login', { data: { email: 'quan-ly@vi-du.test', password: MAT_KHAU, tenantCode: 'e2e', refreshTransport: 'body' } })).json()).data as { accessToken: string };
  const r = await request.put('/api/v1/kiot/ban-mat-mang/cong-tac', { data: { on, reason: 'ca thử tự động' }, headers: { authorization: `Bearer ${d.accessToken}`, 'idempotency-key': `mm-${on}-${Date.now()}` } });
  expect(r.ok(), await r.text()).toBe(true);
}
// công tắc của cả cửa hàng: trả lại như cũ để ca của tệp khác chạy đúng cấu hình mặc định
test.beforeAll(async ({ request }) => { await congTac(request, true); });
test.afterAll(async ({ request }) => { await congTac(request, false); });

/** Vào quầy và chờ máy giữ đủ gói với dải số. */
async function sanSang(page: Page, quay: Parameters<typeof open>[1]) {
  const dai = page.waitForResponse((r) => r.url().includes('/ban-mat-mang/dai-so') && r.ok());
  await open(page, quay);
  await dai;
  await page.waitForTimeout(300); // dải số ghi xuống IndexedDB sau khi có trả lời, màn không có dấu hiệu nào để chờ
}
const dai = (page: Page) => page.getByTestId('offline');
const soPhieu = async (page: Page) => /(HD|BL|DP)[\w-]+/.exec(await page.getByRole('dialog').innerText())![0];
const quetHai = async (page: Page) => {
  await scan(page, HANG.khan.barcode, HANG.khan.barcode);
  await expect(row(page, HANG.khan.name)).toHaveCount(1);
  await expect(page.getByTestId('total')).toContainText('70.000');
};
const thuTien = async (page: Page) => { await page.keyboard.press('F7'); await expect(confirm(page)).toBeEnabled(); await page.keyboard.press('Enter'); };

test('cắt mạng vẫn bán được; tải lại trang hàng đợi còn nguyên; có mạng gửi bù thành đúng một đơn, đúng số đã in, đúng tiền, kể cả khi mất trả lời lần đầu', async ({ page, context }) => {
  await sanSang(page, 'MATDUT');
  await context.setOffline(true);
  await quetHai(page);
  await expect(dai(page)).toHaveAttribute('data-active', 'true');
  await thuTien(page);
  await expect(receipt(page).getByTestId('receipt-total')).toContainText('70.000');
  const so = await soPhieu(page);
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toHaveCount(0);
  await expect(dai(page)).toContainText('1 đơn chờ gửi (70.000)');
  expect(await salesOf('MATDUT')).toEqual([]);

  await page.route(DON, (r) => r.abort('connectionreset'));
  await context.setOffline(false);
  await page.reload();
  await expect(search(page)).toBeFocused();
  await expect(dai(page)).toContainText('1 đơn chờ gửi (70.000)');
  expect(await salesOf('MATDUT')).toEqual([]);

  await page.unroute(DON);
  let mat = 0;
  await page.route(DON, async (r) => { const x = await r.fetch(); if (mat++ === 0) return r.abort('connectionreset'); return r.fulfill({ response: x }); });
  const gui = page.getByRole('button', { name: 'Gửi lại ngay', exact: true });
  await gui.click();
  await expect.poll(async () => (await salesOf('MATDUT')).length).toBe(1);
  await expect(async () => { if (await gui.isEnabled({ timeout: 500 }).catch(() => false)) await gui.click(); await expect(page.getByTestId('offline-sent')).toContainText('Đã gửi 1 đơn', { timeout: 1_000 }); }).toPass({ timeout: 30_000 });
  expect((await salesOf('MATDUT')).map((x) => [x.sale_no, Number(x.total)])).toEqual([[so, 70000]]);
  expect((await paymentsOf('MATDUT')).map((x) => [x.method, Number(x.amount)])).toEqual([['TM', 70000]]);
  await expect(dai(page)).toHaveCount(0);
  await page.reload();
  await expect(search(page)).toBeFocused();
  expect(await salesOf('MATDUT')).toHaveLength(1);
});

test('đơn đã ghi mà mất trả lời rồi mất mạng: bán dự phòng không ra đơn thứ hai, máy báo cả số đã in lẫn số máy chủ', async ({ page, context }) => {
  await sanSang(page, 'MATSO');
  await quetHai(page);
  await loseReplies(page, 99);
  await thuTien(page);
  await expect.poll(async () => (await salesOf('MATSO')).length).toBe(1);
  await context.setOffline(true);
  const du = page.getByRole('button', { name: 'Bán dự phòng', exact: true });
  await expect(du.or(receipt(page)).first()).toBeVisible({ timeout: 25_000 });
  if (await du.isVisible()) await du.click();
  await expect(receipt(page)).toBeVisible();
  const so = await soPhieu(page), [don] = await salesOf('MATSO');
  expect(so).not.toBe(don!.sale_no);
  await page.keyboard.press('Enter');
  await context.setOffline(false);
  await expect(page.getByTestId('offline-renumbered')).toContainText(`Phiếu đã in số ${so}, máy chủ ghi là ${String(don!.sale_no)}`, { timeout: 30_000 });
  expect(await salesOf('MATSO')).toHaveLength(1);
});

test('máy đổi quầy: đơn mất mạng của quầy cũ hiện trên dải và gửi về đúng quầy cũ', async ({ page, context }) => {
  await sanSang(page, 'MATDOIA');
  await context.setOffline(true);
  await quetHai(page);
  await thuTien(page);
  await expect(receipt(page)).toBeVisible();
  await page.keyboard.press('Enter');
  await page.route(DON, (r) => r.abort('connectionreset'));
  await context.setOffline(false);
  await page.getByRole('combobox', { name: 'Quầy', exact: true }).selectOption('MATDOIB');
  const cu = page.locator('[data-testid="offline-other"][data-quay="MATDOIA"]');
  await expect(cu).toContainText('Còn 1 đơn của quầy MATDOIA (70.000)');
  await page.unroute(DON);
  await expect(async () => { const g = page.getByRole('button', { name: 'Gửi lại ngay', exact: true }); if (await g.isEnabled({ timeout: 500 }).catch(() => false)) await g.click(); await expect(cu).toHaveCount(0, { timeout: 1_000 }); }).toPass({ timeout: 30_000 });
  expect([(await salesOf('MATDOIA')).map((x) => Number(x.total)), await salesOf('MATDOIB')]).toEqual([[70000], []]);
});

test('trình duyệt không mở được IndexedDB: màn bán có mạng vẫn bán bình thường', async ({ page }) => {
  await page.addInitScript(() => { indexedDB.open = () => { throw new DOMException('bị chặn', 'SecurityError'); }; });
  await open(page, 'MATDOIB');
  const truoc = (await salesOf('MATDOIB')).length;
  await quetHai(page);
  await thuTien(page);
  await expect(receipt(page).getByTestId('receipt-total')).toContainText('70.000');
  expect(await salesOf('MATDOIB')).toHaveLength(truoc + 1);
  await expect(dai(page)).toHaveCount(0);
});
