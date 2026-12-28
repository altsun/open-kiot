// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 07:05 PM Johnny Chu - Chu Hoàng Anh] L3-MA-LOI — E2E bảng Phiếu chuyển kho trên API + PostgreSQL thật: đủ cột, Làm mới, chia trang 50 (open-pos@104b3075:react/src/features/khoChuyen/ChuyenKhoPage.tsx:33, 203-252).
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { vn } from './de-nghi-mau';
import { client, HANG, itemId, open, vaoChiNhanh } from './mau';

test.beforeAll(() => query("INSERT INTO kiot_quay (tenant_id, code, name, kho, chi_nhanh, created_by) VALUES (9001, 'BB1', 'Quầy BB1', 'KB1', 'CNB1', 'e2e'), (9001, 'BB2', 'Quầy BB2', 'KB2', 'CNB2', 'e2e')"));
test.afterAll(() => query("UPDATE kiot_quay SET archived_at = now() WHERE tenant_id = 9001 AND code IN ('BB1', 'BB2')"));

test('bảng chuyển kho: đủ cột, Làm mới thấy đề nghị vừa lập ở máy khác, nút Sửa mở đúng đề nghị, 50 dòng một trang, đổi bộ lọc thì về trang đầu', async ({ page, request }) => {
  const chu = await client(request), item = await itemId(HANG.mu.sku);
  await chu('/api/v1/kiot/ton-kho/kiem-ke', { kho: 'KB1', lines: [{ item_id: item, counted: '100' }] });
  const lap = async (qty: string, note = '') => String((await chu('/api/v1/kiot/de-nghi-chuyen', { chi_nhanh: 'CNB1', to_chi_nhanh: 'CNB2', note, lines: [{ line_key: 'a', item_id: item, qty }] })).request_no);
  const dau = await lap('1');
  await open(page, 'BB1' as never, 'quan-ly@vi-du.test');
  await page.getByRole('link', { name: 'Phiếu chuyển kho' }).click();
  await vaoChiNhanh(page, 'CNB1', page.getByRole('combobox', { name: 'Chi nhánh', exact: true }));
  const hang = (no: string) => page.locator('tbody tr').filter({ hasText: no }), thanh = page.getByRole('navigation', { name: 'Phân trang' }), nut = (name: string) => thanh.getByRole('button', { name });
  await expect(hang(dau)).toBeVisible();
  for (const [i, x] of ['Đề nghị', 'Phiếu CK', 'Đi → Về', 'Ngày', 'SL / số dòng', 'Trạng thái'].entries()) await expect(page.locator('thead tr').first().locator('th').nth(i)).toContainText(x);

  const moi = await lap('3');
  await expect(hang(moi)).toHaveCount(0);
  await page.getByRole('button', { name: 'Làm mới' }).click();
  await expect(hang(moi).locator('td')).toHaveText([moi, '', 'CNB1 → CNB2 (KB2)', vn(0), '3 / 1 dòng', 'Chờ duyệt', 'Sửa']);
  await page.getByRole('button', { name: `Sửa đề nghị ${moi}`, exact: true }).click();
  await expect(page.getByRole('dialog').first()).toHaveAttribute('aria-label', `Sửa phiếu đề nghị điều chuyển ${moi}`);
  await page.getByRole('dialog').first().getByRole('button', { name: 'Huỷ (Esc)', exact: true }).click();

  for (let i = 0; i < 10; i++) await Promise.all(Array.from({ length: 5 }, () => lap('1')));
  await page.getByRole('button', { name: 'Làm mới' }).click();
  await expect(thanh).toContainText('Tổng: 52 lần chuyển · số lượng 54');
  await expect(thanh).toContainText('Trang 1 / 2');
  await expect(page.locator('tbody tr')).toHaveCount(50);
  await expect(nut('Trang trước')).toBeDisabled();
  await nut('Trang sau').click();
  await expect(thanh).toContainText('Trang 2 / 2');
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await expect(hang(dau)).toBeVisible();
  await expect(nut('Trang sau')).toBeDisabled();
  await page.getByRole('button', { name: 'Làm mới' }).click();
  await expect(page.getByRole('button', { name: 'Làm mới' })).toBeEnabled();
  await expect(thanh).toContainText('Trang 2 / 2'); // làm mới thì ở nguyên trang đang xem
  await page.getByLabel('Tìm số phiếu / chi nhánh').fill(dau);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(nut('Trang sau')).toHaveCount(0);
  await page.getByLabel('Tìm số phiếu / chi nhánh').fill('');
  await expect(thanh).toContainText('Trang 1 / 2');
});
