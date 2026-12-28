// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:53 AM Johnny Chu - Chu Hoàng Anh] L1-DOI-CHIEU — E2E những mục màn bán của OpenPOS chưa có ca riêng: phím chọn khách, bán tiếp tra lại hồ sơ, nhãn giảm giá ở dòng, dòng giảm tay không cộng dồn, đơn chỉ có quà.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, HANG_RIENG, client, confirm, dialog, itemId, loseReplies, open, row, scan } from './mau';

const AO = HANG_RIENG.HANMUC_1, O = HANG_RIENG.HANMUC_2;
const khach = (p: Page) => p.getByRole('combobox', { name: 'Khách hàng' });
const tenKH = (p: Page) => p.getByLabel('Tên KH');
const nhac = (p: Page, text: string) => p.getByRole('status').filter({ hasText: text });

test('ô khách: mũi tên xuống, lên đổi dòng đang trỏ và quay vòng, Enter lấy dòng đó; gõ đủ SĐT rồi Enter lấy đúng khách của số', async ({ page, request }) => {
  const post = await client(request);
  for (const [phone, name] of [['0944000111', 'Cô Diệu An'], ['0944000222', 'Cô Diệu Bình'], ['0944000333', 'Cô Diệu Chi']]) await post('/api/v1/kiot/khach', { phone, name, address: '', tax_code: '', email: '' });
  await open(page, 'DCKHACH');
  await page.keyboard.press('F4');
  await khach(page).fill('dieu');
  const ds = page.getByRole('listbox', { name: 'Khách tìm được' }), dong = ds.getByRole('option'), tro = ds.getByRole('option', { selected: true });
  await expect(dong).toHaveCount(3);
  await expect(tro).toHaveText((await dong.nth(0).textContent())!);
  await page.keyboard.press('ArrowDown');
  await expect(tro).toHaveText((await dong.nth(1).textContent())!);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp'); // từ dòng đầu lên dòng cuối
  await expect(tro).toHaveText((await dong.nth(2).textContent())!);
  const ten = await dong.nth(2).locator('td').nth(1).textContent();
  await page.keyboard.press('Enter');
  await expect(tenKH(page)).toHaveValue(ten!);
  await page.getByRole('button', { name: /Bỏ chọn khách/ }).click();
  await khach(page).fill('0944000222');
  await expect(page.getByRole('option', { name: 'Cô Diệu Bình' })).toBeVisible();
  await khach(page).press('Enter');
  await expect(tenKH(page)).toHaveValue('Cô Diệu Bình');
});

test('Bán tiếp từ màn Đơn hàng: tra lại hồ sơ mới nhất; không tra được thì dùng tạm tên và SĐT trên đơn; khách lẻ không có nút; hoá đơn đang chờ xác nhận thì không đổi khách', async ({ page, request }) => {
  const post = await client(request), khan = await itemId(HANG.khan.sku);
  await post('/api/v1/kiot/khach', { phone: '0944000444', name: 'Cô Hiền', address: '', tax_code: '', email: '' });
  const sell = (rest: object) => post('/api/v1/kiot/ban-hang', { quay: 'DCBANTIEP', lines: [{ line_key: 'a', item_id: khan, unit: 'Gói', qty: '1' }], payments: [{ method: 'TM', amount: '35000' }], ...rest });
  const le = await sell({}), co = await sell({ partner_code: '0944000444' });
  await query("UPDATE kiot_khach SET address = '9 Hàng Mã' WHERE phone = '0944000444'"); // hồ sơ đổi sau khi bán
  const dong = (no: string) => page.locator('.ks-orders tbody tr').filter({ hasText: no });
  const banTiep = async () => { await page.getByRole('link', { name: 'Đơn hàng' }).click(); await dong(co.sale_no!).getByRole('button', { name: 'Bán tiếp cho Cô Hiền' }).click(); };
  await open(page, 'DCBANTIEP');
  await banTiep();
  await expect(nhac(page, 'Đã chọn khách Cô Hiền')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Địa chỉ' })).toHaveValue('9 Hàng Mã');
  await page.getByRole('link', { name: 'Đơn hàng' }).click();
  await expect(dong(le.sale_no!)).toBeVisible();
  await expect(dong(le.sale_no!).getByRole('button', { name: /^Bán tiếp/ })).toHaveCount(0);

  await page.route('**/api/v1/kiot/khach?*', (r) => r.abort('connectionreset'));
  await banTiep();
  await expect(nhac(page, 'Không tra được hồ sơ khách, đang dùng tạm SĐT và tên Cô Hiền')).toBeVisible();
  await expect(tenKH(page)).toHaveValue('Cô Hiền');
  await expect(khach(page)).toHaveValue('0944000444');
  await page.unroute('**/api/v1/kiot/khach?*');

  await page.getByRole('button', { name: /Bỏ chọn khách/ }).click();
  await scan(page, HANG.khan.barcode);
  const net = await loseReplies(page, 1, true);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect.poll(() => net.processed).toBe(1);
  await page.reload();
  await expect(page.getByText('Chưa rõ đơn đã tạo hay chưa')).toBeVisible();
  await banTiep();
  await expect(nhac(page, 'chưa gắn được khách')).toBeVisible();
  await expect(tenKH(page)).toHaveValue('Bán cho người tiêu dùng');
});

test('nhãn trước tên hàng: KM, GIẢM TAY kèm số tiền, TẶNG; tiền hàng, chiết khấu, tổng cộng đúng; quét lại mã đang giảm tay thì ra dòng mới, mã không giảm thì cộng dồn', async ({ page, request }) => {
  const post = await client(request), km = await post('/api/v1/kiot/khuyen-mai', { code: 'DCAO', name: 'Áo giảm 10%', kind: 'percent', active: true, rules: [{ type: 'percent', item_id: await itemId(AO.sku), pct: '10' }] });
  try {
    await open(page, 'DCGIO', 'quan-ly@vi-du.test');
    await scan(page, AO.barcode, O.barcode, O.barcode);
    await expect(row(page, AO.name)).toContainText('KM −10.000');
    await expect(row(page, O.name)).toHaveCount(1);
    await expect(page.getByLabel(`Số lượng ${O.name}`)).toHaveValue('2');
    await page.getByLabel(`Chiết khấu tiền ${O.name}`).fill('5000');
    await page.keyboard.press('Enter');
    await dialog(page).getByRole('textbox').fill('móp hộp');
    await dialog(page).getByRole('button', { name: 'Lưu' }).click();
    await expect(row(page, O.name)).toContainText('GIẢM TAY −5.000');
    await expect(page.getByTestId('sum-goods')).toHaveText('180.000');
    await expect(page.getByTestId('sum-discount')).toHaveText('−15.000');
    await expect(page.getByTestId('total')).toHaveText('165.000');
    await expect(page.locator('.ks-total dt')).toHaveText('Tổng thanh toán');
    await scan(page, O.barcode, O.barcode);
    const hai = row(page, O.name);
    await expect(hai).toHaveCount(2);
    await expect(hai.nth(0)).toContainText('GIẢM TAY −5.000');
    await expect(hai.nth(1)).not.toContainText('GIẢM TAY');
    await expect(page.getByLabel(`Số lượng ${O.name}`).nth(1)).toHaveValue('2');
    await page.getByRole('button', { name: 'Thêm quà ngoài CTKM' }).click();
    await dialog(page).getByLabel('Hàng tặng').fill(HANG.khan.barcode);
    await page.keyboard.press('Enter');
    await dialog(page).getByLabel(/^Lý do tặng/).fill('khai trương');
    await dialog(page).getByRole('button', { name: 'Thêm quà', exact: true }).click();
    await expect(row(page, HANG.khan.name)).toContainText('TẶNG');
  } finally { await post(`/api/v1/kiot/khuyen-mai/${km.id}/luu-tru`, {}); }
});

test('đơn chỉ có quà mã không gửi thuế: nút Thanh toán khoá kèm lý do; thêm hàng khách mua thì thu tiền được', async ({ page }) => {
  const guiThue = async (on: boolean) => query('UPDATE kiot_hang_ban SET gui_thue = $2 WHERE item_id = $1', [await itemId(O.sku), on]);
  await guiThue(false);
  try {
    await open(page, 'DCGIO', 'quan-ly@vi-du.test');
    await page.getByRole('button', { name: 'Thêm quà ngoài CTKM' }).click();
    await dialog(page).getByLabel('Hàng tặng').fill(O.barcode);
    await page.keyboard.press('Enter');
    await dialog(page).getByLabel(/^Lý do tặng/).fill('khai trương');
    await dialog(page).getByRole('button', { name: 'Thêm quà', exact: true }).click();
    const thu = page.getByRole('button', { name: 'Thanh toán', exact: true });
    await expect(thu).toBeDisabled();
    await expect(thu).toHaveAttribute('title', 'Tổng bằng 0, chưa thanh toán được');
    await page.keyboard.press('F7');
    await expect(dialog(page)).toHaveCount(0);
    await scan(page, HANG.khan.barcode);
    await expect(page.getByTestId('total')).toHaveText('35.000');
    await expect(thu).toBeEnabled();
  } finally { await guiThue(true); }
});
