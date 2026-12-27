// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:14 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH — E2E khách, ghi nợ, giảm tay, quà tay trên API + PostgreSQL thật; mọi khẳng định về tiền và người nợ đọc ở CSDL.
import { expect, test, type Page } from '@playwright/test';
import { paymentsOf, query } from './csdl';
import { HANG, KHACH, confirm, dialog, open, receipt, row, scan, search } from './mau';

const customer = (p: Page) => p.getByRole('combobox', { name: 'Khách hàng' });
const saved = (quay: string) => query(`SELECT s.total::text, s.paid_total::text AS paid, s.debt_total::text AS debt, s.partner_code AS code, s.partner_name AS name, s.partner_phone AS phone FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id WHERE q.code = $1 ORDER BY s.id`, [quay]);
const savedLines = (quay: string) => query(`SELECT l.sku, l.unit_qty::float AS qty, l.discount_gross::text AS discount, l.is_gift AS gift, l.manual_reason AS reason, l.gross::text FROM kiot_sale_line l JOIN kiot_sale s ON s.id = l.sale_id AND s.tenant_id = l.tenant_id JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id WHERE q.code = $1 ORDER BY l.id`, [quay]);
async function payExact(p: Page) {
  await p.keyboard.press('F7');
  await expect(confirm(p)).toBeEnabled();
  await p.keyboard.press('Enter');
  await expect(receipt(p)).toBeVisible();
}

test('khách: F4 tìm theo tên, chọn bằng Enter, đơn lưu đúng mã và SĐT; đơn kế tiếp về khách lẻ', async ({ page }) => {
  await open(page, 'KHACH');
  await scan(page, HANG.khan.barcode);
  await page.keyboard.press('F4');
  await expect(customer(page)).toBeFocused();
  await customer(page).fill('hoa');
  await expect(page.getByRole('option', { name: KHACH.name })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Mã KH')).toHaveValue(KHACH.code);
  await expect(page.getByLabel('Tên KH')).toHaveValue(KHACH.name);
  await expect(customer(page)).toHaveValue(KHACH.phone);
  await expect(search(page)).toBeFocused();
  // tải lại trang: khách vẫn gắn với hoá đơn
  await page.reload();
  await expect(page.getByLabel('Tên KH')).toHaveValue(KHACH.name);
  await payExact(page);
  await expect(receipt(page)).toContainText(KHACH.name);
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Tên KH')).toHaveValue('Bán cho người tiêu dùng');
  await scan(page, HANG.khan.barcode);
  await payExact(page);
  expect(await saved('KHACH')).toMatchObject([{ ...KHACH, debt: '0.00' }, { code: 'KHACH-LE', debt: '0.00' }]);
});

test('khách mới: gõ SĐT chưa có, tạo ngay tại quầy, đơn lưu SĐT làm mã', async ({ page }) => {
  await open(page, 'KHACH');
  await scan(page, HANG.khan.barcode);
  await customer(page).fill('0900000222');
  await expect(page.getByText('Không tìm thấy khách phù hợp.')).toBeVisible();
  await page.getByRole('button', { name: '+ Tạo khách' }).click();
  await page.getByLabel('SĐT 0900000222 chưa có khách, tên khách mới').fill('Anh Tư');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Mã KH')).toHaveValue('Khách mới');
  await payExact(page);
  expect((await saved('KHACH')).at(-1)).toMatchObject({ code: '0900000222', name: 'Anh Tư', phone: '0900000222' });
});

test('ghi nợ: khách lẻ phải nhập đủ tên và SĐT, thu + nợ = tổng; tắt công tắc thì không có nút ghi nợ', async ({ page }) => {
  await open(page, 'NO');
  await scan(page, HANG.sua.barcode);
  await page.keyboard.press('F7');
  await dialog(page).getByLabel('Khách đưa').fill('130000');
  await expect(dialog(page).locator('.ks-change')).toContainText('Còn thiếu');
  await expect(dialog(page).getByTestId('change')).toHaveText(/300\.000/);
  await expect(confirm(page)).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await page.keyboard.press('F7');
  await dialog(page).getByLabel('Khách đưa').fill('130000');
  await dialog(page).getByRole('button', { name: 'Ghi nợ phần còn thiếu 300.000' }).click();
  const owe = dialog(page).getByRole('button', { name: 'Ghi nợ (Enter)' });
  await dialog(page).getByLabel('Tên khách').fill('Cô Năm');
  await dialog(page).getByLabel('Số điện thoại').fill('09000003');
  await expect(owe).toBeDisabled();
  await dialog(page).getByLabel('Số điện thoại').fill('0900000333');
  await expect(owe).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toContainText('300.000');
  await page.keyboard.press('Enter');
  // khách đã gắn thì không hỏi lại; không đưa đồng nào cũng ghi nợ được
  await scan(page, HANG.ta.barcode);
  await customer(page).fill(KHACH.code);
  await page.getByRole('option', { name: KHACH.name }).click();
  await expect(page.getByLabel('Tên KH')).toHaveValue(KHACH.name);
  await page.keyboard.press('F7');
  await dialog(page).getByLabel('Khách đưa').fill('0');
  await dialog(page).getByRole('button', { name: /Ghi nợ phần còn thiếu/ }).click();
  await expect(dialog(page)).toContainText(`Khách nợ: ${KHACH.name}`);
  await owe.click();
  await expect(receipt(page)).toContainText('215.000');
  expect(await saved('NO')).toEqual([
    { total: '430000.00', paid: '130000.00', debt: '300000.00', code: '0900000333', name: 'Cô Năm', phone: '0900000333' },
    { total: '215000.00', paid: '0.00', debt: '215000.00', ...KHACH },
  ]);
  expect(await paymentsOf('NO')).toEqual([{ method: 'TM', amount: '130000.00', tendered: '130000.00' }]);
  await query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,sell_on_credit}', '"off"')`);
  try {
    await page.reload();
    await scan(page, HANG.ta.barcode);
    await page.keyboard.press('F7');
    await dialog(page).getByLabel('Khách đưa').fill('1000');
    await expect(dialog(page).getByText('214.000')).toBeVisible();
    await expect(dialog(page).getByRole('button', { name: /Ghi nợ/ })).toHaveCount(0);
  } finally { await query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,sell_on_credit}', '"on"')`); }
});

test('giảm tay: quản lý giảm theo % và theo tiền, bắt buộc lý do, CSDL lưu số giảm và lý do; thu ngân chỉ xem', async ({ page, browser }) => {
  await open(page, 'GIAM', 'quan-ly@vi-du.test');
  await scan(page, HANG.sua.barcode, HANG.ta.barcode);
  await page.getByLabel(`Chiết khấu % ${HANG.sua.name}`).fill('10');
  await page.keyboard.press('Enter');
  await expect(dialog(page).getByRole('button', { name: 'Lưu' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByTestId('total')).toContainText('645.000');
  await page.getByLabel(`Chiết khấu % ${HANG.sua.name}`).fill('10');
  await page.keyboard.press('Enter');
  await dialog(page).getByRole('textbox').fill('khách VIP');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('total')).toContainText('602.000');
  // để trống = bỏ giảm, không hỏi lý do; số quá tiền dòng hoặc quá 100% không được nhận
  await page.getByLabel(`Chiết khấu % ${HANG.sua.name}`).fill('');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('total')).toContainText('645.000');
  await page.getByLabel(`Chiết khấu tiền ${HANG.ta.name}`).fill('215001');
  await page.keyboard.press('Enter');
  await page.getByLabel(`Chiết khấu % ${HANG.ta.name}`).fill('101');
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toHaveCount(0);
  await page.getByLabel(`Chiết khấu % ${HANG.sua.name}`).fill('10');
  await page.keyboard.press('Enter');
  await dialog(page).getByRole('textbox').fill('khách VIP');
  await page.keyboard.press('Enter');
  await page.getByLabel(`Chiết khấu tiền ${HANG.ta.name}`).fill('15000');
  await page.keyboard.press('Enter');
  await dialog(page).getByRole('textbox').fill('móp hộp');
  await dialog(page).getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByTestId('total')).toContainText('587.000');
  await expect(row(page, HANG.ta.name)).toContainText('GIẢM TAY');
  // 1366 px: cột Thành tiền không bị khung tổng tiền che
  expect(await page.locator('.ks-lines').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  await payExact(page);
  expect(await savedLines('GIAM')).toEqual([
    { sku: HANG.sua.sku, qty: 1, discount: '43000.00', gift: false, reason: 'khách VIP', gross: '387000.00' },
    { sku: HANG.ta.sku, qty: 1, discount: '15000.00', gift: false, reason: 'móp hộp', gross: '200000.00' },
  ]);
  const other = await (await browser.newContext()).newPage();
  await open(other, 'GIAM');
  await scan(other, HANG.sua.barcode);
  await expect(row(other, HANG.sua.name)).toBeVisible();
  await expect(other.getByLabel(/^Chiết khấu/)).toHaveCount(0);
  await expect(other.getByRole('button', { name: 'Thêm quà ngoài CTKM' })).toBeDisabled();
  await other.context().close();
});

test('quà tay: thêm quà 0đ có lý do, vẫn trừ tồn, tổng tiền không đổi', async ({ page }) => {
  const onHand = async () => Number((await query(`SELECT b.qty_base::text AS n FROM kiot_stock_balance b JOIN cc_items i ON i.id = b.item_id WHERE i.code = $1`, [HANG.binh.sku]))[0]!.n);
  const before = await onHand();
  await open(page, 'QUA', 'quan-ly@vi-du.test');
  await scan(page, HANG.sua.barcode);
  await page.getByRole('button', { name: 'Thêm quà ngoài CTKM' }).click();
  await dialog(page).getByLabel('Hàng tặng').fill(HANG.binh.barcode);
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toContainText(HANG.binh.name);
  await dialog(page).getByLabel('Số lượng').fill('2');
  const add = dialog(page).getByRole('button', { name: 'Thêm quà', exact: true });
  await expect(add).toBeDisabled();
  await dialog(page).getByLabel(/^Lý do tặng/).fill('khai trương');
  for (const sai of ['0', '1,5']) { await dialog(page).getByLabel('Số lượng').fill(sai); await expect(add).toBeDisabled(); }
  await dialog(page).getByLabel('Số lượng').fill('2');
  await add.click();
  await expect(row(page, HANG.binh.name)).toContainText('TẶNG');
  await expect(page.getByTestId('total')).toContainText('430.000');
  await payExact(page);
  expect((await savedLines('QUA'))[1]).toMatchObject({ sku: HANG.binh.sku, gift: true, reason: 'khai trương', gross: '0.00' });
  expect(await onHand()).toBe(before - 2);
});
