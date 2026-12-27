// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:56 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — E2E bill và đơn hàng trên API + PostgreSQL thật: in bill bằng phím P, in lại từ đơn đã lưu khi giá đã đổi, danh sách theo quầy, tải lại trang vẫn đúng đơn. Chỉ hộp in của trình duyệt được thay bằng bộ ghi.
import { expect, test, type Page } from '@playwright/test';
import { query, salesOf } from './csdl';
import { HANG, confirm, dialog, open, receipt, scan, search, signIn } from './mau';

/** Ghi lại trang in thay cho hộp in của trình duyệt (chạy trong cả khung ẩn). */
async function spyPrint(p: Page) {
  const printed: { page: string; text: string; width: number }[] = [];
  await p.exposeFunction('ghiTrangIn', (x: (typeof printed)[number]) => { printed.push(x); });
  await p.addInitScript(() => {
    window.print = function print(this: Window) {
      const w = this ?? window, d = w.document;
      void (window.top as unknown as { ghiTrangIn: (x: unknown) => void }).ghiTrangIn({ page: d.getElementById('bill-page')?.textContent ?? '', text: d.body.innerText || d.body.textContent || '', width: d.querySelector('.bill')?.getBoundingClientRect().width ?? 0 });
      w.dispatchEvent(new Event('afterprint'));
    };
  });
  return printed;
}
async function sell(p: Page, given: string, ...codes: string[]) {
  await scan(p, ...codes);
  await p.keyboard.press('F7');
  await dialog(p).getByLabel('Khách đưa').fill(given);
  await expect(confirm(p)).toBeEnabled();
  await p.keyboard.press('Enter');
  await expect(receipt(p)).toBeVisible();
}

test('in bill: phím P in đúng đơn vừa chốt, khổ 80 mm, xem trước giống bản in, khung in được dọn', async ({ page }) => {
  const printed = await spyPrint(page);
  await open(page, 'BILL');
  await sell(page, '700000', HANG.sua.barcode, HANG.ta.barcode);
  await page.keyboard.press('p'); // bấm ngay, chưa chờ bill hiện
  await expect.poll(() => printed.length).toBe(1);
  const [sale] = await salesOf('BILL');
  const bill = printed[0]!;
  for (const x of [String(sale!.sale_no), 'CỬA HÀNG E2E', 'Lan', '645.000', 'Thuế GTGT 8%', 'Thuế GTGT 10%', '700.000', '55.000']) expect(bill.text.toUpperCase()).toContain(x.toUpperCase());
  const mm = /size: 80mm (\d+)mm/.exec(bill.page);
  expect(Number(mm?.[1])).toBeGreaterThan(60);
  expect(Math.round((bill.width * 25.4) / 96)).toBe(72);
  await expect(page.locator('iframe[data-bill]')).toHaveCount(0);
  await expect(page.getByTestId('bill-preview')).toContainText(String(sale!.sale_no));
  await dialog(page).getByRole('button', { name: 'In bill (P)' }).click();
  await expect.poll(() => printed.length).toBe(2);
  expect(printed[1]!.text).toBe(bill.text);
});

test('đơn hàng: danh sách đúng quầy có dòng cộng, mở đơn, tải lại vẫn đúng đơn, in lại đúng số đã lưu dù giá đã đổi', async ({ page }) => {
  const printed = await spyPrint(page);
  await open(page, 'DON');
  await sell(page, '100000', HANG.doiGia.barcode);
  await page.keyboard.press('p');
  await expect.poll(() => printed.length).toBe(1);
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toHaveCount(0);
  await sell(page, '200000', HANG.binh.barcode);
  await page.keyboard.press('Enter');
  await query(`UPDATE kiot_gia SET gia = gia + 1000 WHERE item_id IN (SELECT id FROM cc_items WHERE code = $1)`, [HANG.doiGia.sku]);
  const sales = await salesOf('DON');
  await page.getByRole('link', { name: 'Đơn hàng' }).click();
  await expect(page.getByTestId('orders-total')).toContainText('224.000');
  await expect(page.locator('.ks-orders')).toContainText('2 đơn');
  await page.getByText(String(sales[0]!.sale_no), { exact: true }).click();
  await expect(page.getByTestId('order-detail')).toContainText('Yếm ăn vải');
  await page.reload();
  await expect(page.getByTestId('order-detail')).toContainText('35.000');
  await dialog(page).getByRole('button', { name: 'In lại bill' }).click();
  await expect.poll(() => printed.length).toBe(2);
  expect(printed[1]!.text).toBe(printed[0]!.text);
  await dialog(page).getByRole('button', { name: 'Đóng', exact: true }).last().click();
  await expect(page.getByTestId('order-detail')).toHaveCount(0);
  // quầy khác không có hai đơn này
  await page.getByRole('combobox', { name: 'Quầy', exact: true }).selectOption('TRONG');
  await expect(page.getByText('Không có đơn nào trong khoảng lọc.')).toBeVisible();
});

test('người khác mở đơn: thu ngân là người đã bán, không phải người đang xem; đơn không có thì báo không tìm thấy', async ({ page }) => {
  await signIn(page, 'minh@vi-du.test');
  await expect(page.getByRole('combobox', { name: 'Quầy', exact: true })).toBeVisible();
  const [sale] = await query(`SELECT s.doc_ref FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'DON' ORDER BY s.id LIMIT 1`);
  await page.goto(`/#/don-hang/${encodeURIComponent(String(sale!.doc_ref))}`);
  await expect(page.getByTestId('order-detail')).toBeVisible();
  await expect(page.getByTestId('order-detail')).toContainText('Lan');
  await expect(page.getByTestId('order-detail')).not.toContainText('Minh');
  await page.goto('/#/don-hang/kiot.sale:00000000000000000000000000');
  await expect(dialog(page)).toContainText('Không tìm thấy đơn này');
});

test('bảng tìm: bấm ra ngoài thì đóng, không thấy mã thì chữ được bôi đen để quét đè', async ({ page }) => {
  await open(page, 'TRONG');
  await search(page).fill('sữa');
  await expect(page.locator('.ks-found tbody tr').first()).toBeVisible();
  await page.locator('.ks-pay').click({ position: { x: 5, y: 5 } });
  await expect(page.locator('.ks-found')).toHaveCount(0);
  await expect(search(page)).toHaveValue('sữa');
  await scan(page, '9999999999999');
  await expect(search(page)).toHaveValue('9999999999999');
  expect(await search(page).evaluate((e: HTMLInputElement) => [e.selectionStart, e.selectionEnd])).toEqual([0, 13]);
});

test('xem trước bill dùng đúng HTML và CSS của bản in; trình duyệt không báo đã in thì 60 giây sau khung in được dọn', async ({ page }) => {
  await page.addInitScript(() => { window.print = () => undefined; }); // không bao giờ bắn afterprint
  await open(page, 'BILLXEM');
  await sell(page, '500000', HANG.sua.barcode);
  const preview = page.getByTestId('bill-preview');
  await expect(preview).toBeVisible();
  await page.clock.install();
  await page.keyboard.press('p');
  const frame = page.locator('iframe[data-bill]');
  await expect(frame).toHaveCount(1);
  const [seen, printed] = await page.evaluate(() => {
    const parts = (root: ParentNode) => ({ html: root.querySelector('.bill')!.outerHTML, css: [...root.querySelectorAll('style')].map((x) => x.textContent).join('\n') });
    return [parts(document.querySelector('[data-testid="bill-preview"]')!), parts(document.querySelector<HTMLIFrameElement>('iframe[data-bill]')!.contentDocument!)];
  });
  expect(printed!.html).toBe(seen!.html);
  expect(printed!.css).toContain(seen!.css.trim());
  await page.clock.runFor(59_000);
  await expect(frame).toHaveCount(1);
  await page.clock.runFor(1_500);
  await expect(frame).toHaveCount(0);
});
