// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:25 AM Johnny Chu - Chu Hoàng Anh] L1-DONG-GIO — E2E ô khách hàng, dòng quà tay, và dòng chưa khai thuế / chưa khai giá trong giỏ, trên API + PostgreSQL thật.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, HANG_RIENG, confirm, dialog, itemId, loseReplies, open, receipt, row, scan } from './mau';

const o = (p: Page) => p.getByRole('combobox', { name: 'Khách hàng' });
const taoKhach = (p: Page) => p.getByRole('button', { name: '+ Tạo khách' });
const tong = (p: Page) => p.getByTestId('total');

test('ô khách: Tạo khách chỉ mở khi đủ 10 số và không tìm thấy; khách đã chọn chỉ hiện SĐT; × và Khách lẻ đưa về khách lẻ; đơn đang dở thì khoá', async ({ page }) => {
  await open(page, 'OKHACH');
  await scan(page, HANG.khan.barcode);
  await expect(o(page)).toHaveAttribute('autocomplete', 'off');
  await o(page).fill('093711122');
  await expect(taoKhach(page)).toBeDisabled();
  await expect(taoKhach(page)).toHaveAttribute('title', 'Gõ đủ số điện thoại (10 số) để tạo khách');
  await page.getByRole('button', { name: 'Khách lẻ', exact: true }).click(); // bỏ chữ đang gõ, bán cho người tiêu dùng
  await expect(o(page)).toHaveValue('');
  await expect(page.getByLabel('Mã KH')).toHaveValue('KL');
  await o(page).fill('chữ thử');
  await page.getByRole('button', { name: 'Xóa tìm kiếm' }).click();
  await expect(o(page)).toHaveValue('');

  await o(page).fill('0937111222');
  await expect(taoKhach(page)).toBeEnabled();
  await taoKhach(page).click();
  await page.getByLabel(/^SĐT 0937111222 chưa có khách/).fill('Chị Ô Khách');
  await page.getByRole('button', { name: 'Dùng khách mới' }).click();
  await expect(o(page)).toHaveValue('0937111222');
  await expect(o(page)).not.toBeEditable();
  await expect(o(page)).toHaveAttribute('title', 'Chị Ô Khách');
  await page.getByRole('button', { name: 'Bỏ chọn khách (về khách lẻ)' }).click();
  await expect(o(page)).toHaveValue('');
  await expect(o(page)).toBeEditable();
  await expect(page.getByLabel('Tên KH')).toHaveValue('Bán cho người tiêu dùng');

  await loseReplies(page, 4); // lần đầu và ba lần tự gửi lại
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Chưa rõ đơn đã tạo hay chưa')).toBeVisible({ timeout: 20_000 });
  await expect(o(page)).toBeDisabled();
  await page.getByRole('button', { name: 'Gửi lại' }).click();
  await expect(receipt(page)).toBeVisible();
  expect(await query(`SELECT s.partner_name AS ten FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'OKHACH'`)).toHaveLength(1);
});

test('quà tay: sửa số lượng ngay ở dòng, số 0 không nhận; xoá dòng quà thì hàng bán còn nguyên; đơn lưu đúng số quà vừa sửa', async ({ page }) => {
  await open(page, 'QUATAY', 'quan-ly@vi-du.test');
  await scan(page, HANG.sua.barcode);
  await expect(tong(page)).toContainText('430.000');
  const them = async () => {
    await page.getByRole('button', { name: 'Thêm quà ngoài CTKM' }).click();
    await dialog(page).getByLabel('Hàng tặng').fill(HANG.binh.barcode);
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toContainText(HANG.binh.name);
    await dialog(page).getByLabel(/^Lý do tặng/).fill('khách quen');
    await dialog(page).getByRole('button', { name: 'Thêm quà', exact: true }).click();
  };
  const qua = row(page, HANG.binh.name);
  await them();
  await qua.getByRole('button', { name: /^Bỏ/ }).click();
  await expect(qua).toHaveCount(0);
  await expect(row(page, HANG.sua.name)).toHaveCount(1);
  await them();
  await qua.getByLabel(/^Số lượng/).fill('3'); await page.keyboard.press('Enter');
  await qua.getByLabel(/^Số lượng/).fill('0'); await page.keyboard.press('Enter');
  await expect(qua.getByLabel(/^Số lượng/)).toHaveValue('3');
  await expect(tong(page)).toContainText('430.000');
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  expect(await query(`SELECT l.unit_qty::float AS sl, l.gross::float AS tien FROM kiot_sale_line l JOIN kiot_sale s ON s.id = l.sale_id JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'QUATAY' AND l.is_gift`)).toEqual([{ sl: 3, tien: 0 }]);
});

test('hai mã trong giỏ vừa mất thuế suất: đếm đúng hai mã, cột thuế ghi chưa khai ở đúng dòng; khai lại thì bán được; ĐVT mất giá thì ghi chưa khai giá', async ({ page }) => {
  const A = HANG_RIENG.KHAITHUE_A, B = HANG_RIENG.KHAITHUE_B, canhBao = page.getByText(/mã chưa khai thuế, chưa bán được/), chuaKhai = (ten: string) => row(page, ten).getByText('chưa khai', { exact: true });
  const ids = [await itemId(A.sku), await itemId(B.sku)];
  await open(page, 'KHAITHUE');
  await scan(page, A.barcode, B.barcode, HANG.khan.barcode);
  await expect(row(page, B.name)).toContainText('8%');
  await expect(canhBao).toHaveCount(0);
  const cu = await query('SELECT * FROM kiot_hang_ban WHERE item_id = ANY($1::text[])', [ids]);
  await query('DELETE FROM kiot_hang_ban WHERE item_id = ANY($1::text[])', [ids]);
  await row(page, A.name).getByRole('button', { name: /^Tăng/ }).click();
  await expect(canhBao).toHaveText('Có 2 mã chưa khai thuế, chưa bán được.');
  await expect(chuaKhai(A.name)).toBeVisible();
  await expect(chuaKhai(B.name)).toBeVisible();
  await expect(chuaKhai(HANG.khan.name)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Thanh toán', exact: true })).toBeDisabled();
  await row(page, B.name).getByRole('button', { name: /^Bỏ/ }).click();
  await expect(canhBao).toHaveText('Có 1 mã chưa khai thuế, chưa bán được.');
  for (const r of cu) await query(`INSERT INTO kiot_hang_ban (${Object.keys(r).filter((k) => k !== 'id').join(', ')}) VALUES (${Object.keys(r).filter((k) => k !== 'id').map((_, i) => `$${i + 1}`).join(', ')})`, Object.entries(r).filter(([k]) => k !== 'id').map(([, v]) => v));
  await row(page, A.name).getByRole('button', { name: /^Tăng/ }).click();
  await expect(canhBao).toHaveCount(0);
  await expect(chuaKhai(A.name)).toHaveCount(0);
  await expect(tong(page)).toContainText('245.000'); // 3 × 70.000 + 35.000
  await query('DELETE FROM kiot_gia WHERE item_id = $1', [ids[0]]);
  await row(page, A.name).getByRole('button', { name: /^Tăng/ }).click();
  await expect(row(page, A.name)).toContainText('0 · chưa khai giá');
  await expect(row(page, HANG.khan.name)).not.toContainText('chưa khai giá');
  await expect(page.getByRole('button', { name: 'Thanh toán', exact: true })).toBeDisabled();
});
