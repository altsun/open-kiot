// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:00 PM Johnny Chu - Chu Hoàng Anh] L1-BILLZ — E2E bill Z và combo trên bill: phiếu quà in cùng lượt với bill chính, cảnh báo quà gửi thuế, gom món theo bộ. API + PostgreSQL thật.
import { expect, test, type Page } from '@playwright/test';
import { query, salesOf } from './csdl';
import { HANG, HANG_RIENG, client, confirm, dialog, itemId, open, receipt, scan, spyPrint } from './mau';

const bills = (p: Page) => p.getByTestId('bill-preview');
async function giveCap(p: Page, x: { barcode: string; name: string } = HANG.mu) {
  await p.getByRole('button', { name: 'Thêm quà ngoài CTKM' }).click();
  await dialog(p).getByLabel('Hàng tặng').fill(x.barcode);
  await p.keyboard.press('Enter');
  await expect(dialog(p)).toContainText(x.name);
  await dialog(p).getByLabel(/^Lý do tặng/).fill('khai trương');
  await dialog(p).getByRole('button', { name: 'Thêm quà', exact: true }).click();
}
async function payCash(p: Page) {
  await p.keyboard.press('F7');
  await expect(confirm(p)).toBeEnabled();
  await p.keyboard.press('Enter');
  await expect(receipt(p)).toBeVisible();
}
const mm = (css: string) => Number(/80mm (\d+)mm/.exec(css)![1]);

test('quà không gửi thuế: màn kết quả báo bill Z, xem trước hai phiếu, P in cả hai trong một lượt, in lại cũng đủ hai', async ({ page }) => {
  const printed = await spyPrint(page);
  await query('UPDATE kiot_hang_ban SET gui_thue = false WHERE item_id = $1', [await itemId(HANG_RIENG.BILLZ.sku)]);
  await open(page, 'BILLZ', 'quan-ly@vi-du.test');
  await scan(page, HANG.khan.barcode, HANG.khan.barcode);
  await giveCap(page, HANG_RIENG.BILLZ);
  await expect(page.getByTestId('total')).toContainText('70.000');
  await payCash(page);
  const no = String((await salesOf('BILLZ'))[0]!.sale_no);
  await expect(receipt(page).locator('p').filter({ hasText: 'Bill Z (hàng tặng, không khai thuế)' }).locator('b')).toHaveText(`${no}Z · 1 dòng`);
  await expect(receipt(page).getByRole('alert')).toHaveCount(0);
  await expect(bills(page)).toHaveCount(2);
  const [main, z] = [bills(page).nth(0), bills(page).nth(1)];
  await expect(main).toContainText('PHIẾU BÁN HÀNG');
  await expect(main).not.toContainText(HANG_RIENG.BILLZ.name);
  await expect(main.locator('.b-row').filter({ hasText: 'Số lượng mặt hàng' })).toHaveText(/2$/);
  await expect(main).toContainText('70.000');
  await expect(z).toContainText('PHIẾU HÀNG TẶNG (BILL Z)');
  await expect(z.locator('.b-row').filter({ hasText: 'Số HĐ' })).toContainText(`${no}Z`);
  await expect(z.locator('.b-row').filter({ hasText: 'Kèm phiếu bán' }).locator('span').last()).toHaveText(no);
  await expect(z.locator('.b-row').filter({ hasText: 'Hàng tặng kèm' })).toContainText('Không thu tiền');
  await expect(z).toContainText(HANG_RIENG.BILLZ.name);
  await expect(z).not.toContainText(HANG.khan.name);
  const tall = Math.max(...await bills(page).locator('.bill').evaluateAll((xs) => xs.map((x) => x.scrollHeight)));
  await page.keyboard.press('p');
  await expect.poll(() => printed.length).toBe(1);
  for (const s of ['PHIẾU BÁN HÀNG', 'PHIẾU HÀNG TẶNG (BILL Z)', HANG.khan.name, HANG_RIENG.BILLZ.name]) expect(printed[0]!.text).toContain(s);
  expect(mm(printed[0]!.page)).toBeGreaterThanOrEqual(Math.floor(tall * 25.4 / 96)); // khổ theo bill cao nhất
  expect(mm(printed[0]!.page)).toBeLessThan(tall * 25.4 / 96 + 20);
  const id = await receipt(page).getAttribute('data-sale-id');
  await page.goto(`/#/don-hang/${id}`);
  await dialog(page).getByRole('button', { name: 'In lại bill' }).click();
  await expect.poll(() => printed.length).toBe(2);
  expect(printed[1]!.text).toBe(printed[0]!.text);
});

test('tặng mã còn gửi thuế: vẫn ra đơn, không có bill Z, báo đúng mã cho thu ngân', async ({ page }) => {
  await open(page, 'QUATHUE', 'quan-ly@vi-du.test');
  await scan(page, HANG.khan.barcode);
  await giveCap(page);
  await payCash(page);
  await expect(receipt(page).getByRole('alert')).toContainText('Đang tặng mã có gửi thuế: MULEN (Mũ len).');
  await expect(bills(page)).toHaveCount(1);
  await expect(bills(page)).toContainText('Mũ len (quà tặng)');
});

test('combo giá cố định: bill gom món dưới tên bộ, giá lẻ và số giảm ở cuối bộ, phần dư in dòng thường', async ({ page, request }) => {
  const post = await client(request), [bot, may] = [await itemId(HANG_RIENG.BILLBO_1.sku), await itemId(HANG_RIENG.BILLBO_2.sku)];
  const km = await post('/api/v1/kiot/khuyen-mai', { code: 'BOBINH', name: 'Combo giặt sấy', kind: 'bundle_combo', active: true, allow_stack: false,
    rules: [{ type: 'bundle', code: 'BO1', name: 'Bộ giặt sấy', items: [{ item_id: bot, qty: '1' }, { item_id: may, qty: '1' }], price: '200000' }] });
  try {
    await open(page, 'BILLBO');
    await scan(page, HANG_RIENG.BILLBO_1.barcode, HANG_RIENG.BILLBO_1.barcode, HANG_RIENG.BILLBO_1.barcode, HANG_RIENG.BILLBO_2.barcode, HANG_RIENG.BILLBO_2.barcode);
    await expect(page.getByTestId('total')).toContainText('435.000');
    await page.keyboard.press('F7');
    await dialog(page).getByRole('button', { name: 'Tiến hành thanh toán' }).click();
    await expect(confirm(page)).toBeEnabled();
    await page.keyboard.press('Enter');
    await expect(receipt(page)).toBeVisible();
    // bill đọc lại từ đơn đã lưu nên hiện sau màn kết quả một nhịp
    const rows = async () => (await bills(page).locator('tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
    await expect.poll(rows).toEqual(['Bộ giặt sấy × 2', 'Bột giặt BOTGIAT · Gói 2 70.000', 'Máy sấy MAYSAY · Cái 2 378.000', 'Giá lẻ 448.000 - giảm 48.000', 'Bột giặt BOTGIAT · Gói 1 35.000 0 35.000']);
    await expect(bills(page).locator('.b-row').filter({ hasText: 'TỔNG THANH TOÁN' })).toContainText('435.000');
    await expect(bills(page).locator('.b-row').filter({ hasText: 'Tổng giảm giá' })).toContainText('-48.000');
  } finally { await post(`/api/v1/kiot/khuyen-mai/${km.id}/luu-tru`, {}); }
});
