// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 10:37 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET-MAN — E2E ca đã chốt kèm đơn bán lúc mất mạng về sau, và màn duyệt ở ba bề rộng, trên API + PostgreSQL thật.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { client, dialog, signIn } from './mau';
import { approve, at, don, dung, KT, LAN, offline, QL, QL2, type Json } from './duyet-mat-mang-mau';

test.beforeAll(({ request }) => dung(request, true));
test.afterAll(don);

test('ca đã chốt: thấy đơn gửi về sau khi chốt và đơn lập khi chưa mở ca mới, ở màn duyệt và ở màn Ca bán', async ({ page, request, browser }) => {
  const post = await client(request, LAN), ca = await post('/api/v1/kiot/ca/mo', { quay: 'DMMB', opening_cash: '0' }) as Json, s = await offline(request, LAN, { quay: 'DMMB' });
  await post('/api/v1/kiot/ca/chot', { ca_id: ca.ca_id, counted_cash: '30000', offline_pending: { count: 1, total: '30000', reason: 'mạng chưa có lại' } });
  // dựng lại thứ tự: đơn này về sau khi ca chốt; đơn thứ hai lập sau khi chốt
  await query('UPDATE kiot_don_mat_mang d SET late_ca_id = $1 FROM kiot_sale s WHERE s.id = d.sale_id AND s.doc_ref = $2', [ca.ca_id, s.sale_id]);
  await offline(request, LAN, { quay: 'DMMB', just: true });
  await at(page, KT, '#/duyet-mat-mang/ca');
  const line = page.locator(`tr[data-ca="${ca.ca_id}"]`);
  for (const w of ['DMMB', '30.000', '35.000', '1 đơn']) await expect(line).toContainText(w);
  await line.getByRole('button').click();
  await expect(page.getByTestId('om-late')).toContainText('30.000');
  await expect(page.getByTestId('om-after')).toContainText('35.000');
  await expect(page.getByTestId('om-report')).toContainText('mạng chưa có lại');
  await page.screenshot({ path: 'output/e2e/duyet-mm-bien-ban.png' });

  const seller = await (await browser.newContext()).newPage();
  await signIn(seller, LAN);
  await expect(seller.getByRole('navigation', { name: 'Màn hình' })).toBeVisible();
  await seller.goto('/#/ca');
  await seller.getByRole('combobox', { name: 'Quầy', exact: true }).selectOption('DMMB');
  await seller.getByText('Ca đã chốt của quầy này').click();
  await expect(seller.locator(`tr[data-ca="${ca.ca_id}"]`)).toContainText('30.000');
  await seller.screenshot({ path: 'output/e2e/duyet-mm-man-ca.png' });
  await seller.close();
});

test('màn vừa ở 1280, 1920 và màn hẹp', async ({ page, request }) => {
  await offline(request, LAN); await offline(request, QL2); await offline(request, QL);
  await at(page, QL);
  for (const [w, h] of [[1280, 800], [1920, 1080], [390, 844]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await expect(page.getByTestId('om-table')).toBeVisible();
    expect(await page.evaluate(() => { const m = document.querySelector('main.om')!; return m.scrollWidth - m.clientWidth; }), `tràn ngang ở ${w}`).toBeLessThanOrEqual(1);
    expect(await page.locator('.om-wrap').evaluate((e) => e.scrollWidth - e.clientWidth), `bảng tràn ở ${w}`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `output/e2e/duyet-mm-${w}.png` });
    await page.getByRole('button', { name: /Xem và duyệt/ }).first().click();
    await expect(approve(page)).toBeVisible();
    await expect(dialog(page)).toContainText('KHAN100 · '); // dòng hàng của phiếu đã tải xong
    await page.screenshot({ path: `output/e2e/duyet-mm-${w}-chi-tiet.png` });
    await dialog(page).getByRole('button', { name: 'Để sau' }).click();
  }
});
