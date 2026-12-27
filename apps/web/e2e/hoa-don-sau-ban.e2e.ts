// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:59 PM Johnny Chu - Chu Hoàng Anh] L1-HOA-DON — E2E hoá đơn điện tử ngay sau thanh toán và ở chi tiết đơn, trên API + PostgreSQL thật. Nhà cung cấp hoá đơn là GIẢ LẬP.
import { expect, test, type Page } from '@playwright/test';
import { query, salesOf } from './csdl';
import { HANG, confirm, dialog, open, receipt, scan, spyPrint } from './mau';

const noi = (issuer: string) => query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,einvoice_issuer}', to_jsonb($1::text)) WHERE code = 'e2e'`, [issuer]);
const hop = (p: Page) => p.getByTestId('einvoice');
const nut = (p: Page, name: string) => dialog(p).getByRole('button', { name, exact: true });
const vat = (p: Page) => p.getByTestId('receipt-einvoice');
const thu = async (p: Page) => { await p.keyboard.press('F7'); await expect(confirm(p)).toBeEnabled(); await p.keyboard.press('Enter'); };
test.beforeEach(() => noi('none')); // ca trước bị dừng giữa chừng thì ca này vẫn bắt đầu đúng
test.afterEach(() => noi('none'));

test('Kiot phát hành: thu tiền xong tự mở hộp hoá đơn; gửi thì in bill ngay và chạy ngầm; người mua sai thì tự mở lại để sửa; chi tiết đơn ghi đã lên thuế', async ({ page }) => {
  await noi('kiot');
  const printed = await spyPrint(page);
  await open(page, 'VATTU');
  await scan(page, HANG.ao.barcode);
  await thu(page);
  await expect(hop(page)).toHaveAttribute('data-state', 'none');
  await expect(receipt(page)).toHaveCount(0);
  await hop(page).getByLabel('Mã số thuế / căn cước').fill('0000000000');
  await hop(page).getByLabel('Tên người mua').fill('Công ty Mẫu');
  await hop(page).getByLabel('Địa chỉ').fill('1 phố Mẫu');
  await nut(page, 'Gửi thuế').click();
  await expect.poll(() => printed.length).toBe(1);
  await expect(receipt(page)).toBeVisible();
  await expect(hop(page)).toBeVisible({ timeout: 15_000 }); // nhà cung cấp từ chối người mua
  await expect(hop(page)).toContainText('Thông tin người mua hoặc mã số thuế chưa đúng');
  await hop(page).getByLabel('Mã số thuế / căn cước').fill('0101243150');
  await nut(page, 'Gửi thuế').click();
  await expect(vat(page)).toContainText('Thành công · ', { timeout: 15_000 });
  await expect(vat(page)).toContainText('GIALAP');
  expect(printed).toHaveLength(1); // sửa rồi gửi lại không in lần nữa
  const [sale] = await salesOf('VATTU');
  await page.keyboard.press('Enter');
  await page.getByRole('link', { name: 'Đơn hàng' }).click();
  await page.getByText(String(sale!.sale_no), { exact: true }).click();
  await page.getByRole('button', { name: /^Đã lên thuế · .*GIALAP/ }).click();
  await expect(hop(page)).toHaveAttribute('data-state', 'done');
  await page.keyboard.press('Escape'); // chỉ hộp trên cùng đóng
  await expect(hop(page)).toHaveCount(0);
  await expect(page.getByTestId('order-detail')).toBeVisible();
});

test('bỏ qua hộp thì mở lại bằng nút Hoá đơn VAT; Kế toán phát hành thì vẫn hỏi người mua nhưng màn kết quả không có nút; chưa bật thì không hỏi gì', async ({ page }) => {
  await noi('kiot');
  await open(page, 'VATMO');
  await scan(page, HANG.ao.barcode);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.down('Enter');
  await hop(page).getByLabel('Tên người mua').focus();
  for (let i = 0; i < 3; i++) await page.keyboard.down('Enter'); // vẫn giữ phím Enter của hộp tiền
  await page.keyboard.up('Enter');
  await expect(hop(page)).toHaveAttribute('data-state', 'none');
  await nut(page, 'Đóng').last().click();
  await expect(vat(page)).toContainText('Chưa gửi');
  await nut(page, 'Hoá đơn VAT').click();
  await expect(hop(page)).toHaveAttribute('data-state', 'none');
  await hop(page).getByLabel('Tên người mua').fill('pp'); // phím P trong ô không được in bill
  await nut(page, 'Đóng').last().click();
  await expect(receipt(page)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toHaveCount(0);

  await noi('accounting');
  await scan(page, HANG.ao.barcode);
  await thu(page);
  await expect(hop(page)).toBeVisible();
  await hop(page).getByLabel('Tên người mua').fill('Chị Mẫu');
  await nut(page, 'Lưu người mua').click();
  await expect(vat(page)).toContainText('Chờ kế toán');
  await expect(nut(page, 'Hoá đơn VAT')).toHaveCount(0);
  await page.keyboard.press('Enter');

  await noi('none');
  await scan(page, HANG.ao.barcode);
  await thu(page);
  await expect(receipt(page)).toBeVisible();
  await expect(vat(page)).toHaveCount(0);
  await expect(hop(page)).toHaveCount(0);
  expect(await query(`SELECT e.state, e.buyer->>'name' AS ten FROM kiot_einvoice e JOIN kiot_sale s ON s.id = e.sale_id JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'VATMO'`)).toEqual([{ state: 'accounting', ten: 'Chị Mẫu' }]);
});
