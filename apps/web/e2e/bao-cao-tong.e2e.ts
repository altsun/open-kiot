// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:15 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-2 — E2E Bán hàng theo danh mục và Doanh số theo ngày trên API + PostgreSQL thật; dùng dữ liệu của bao-cao-ban.e2e.ts.
import { expect, test } from '@playwright/test';
import { baoCao, chan, gieo, khoang, NGAY, vn } from './bao-cao-mau';
import { query } from './csdl';
import { btn, cells, file, line } from './kho-mau';

const D1 = NGAY(1), D0 = NGAY(0);
test.beforeAll(async ({ request }) => { if ((await query("SELECT 1 FROM cc_items WHERE code = '0BC1'")).length === 0) await gieo(request); });

test('theo danh mục: đã trừ hàng trả, nhóm hiện đường cây; chọn nhóm cha gồm nhóm con; kiểu hiển thị chỉ ẩn cột; Excel', async ({ page }) => {
  await baoCao(page, 'Bán hàng theo danh mục');
  await khoang(page, D1, D0);
  await expect(line(page)).toHaveCount(3);
  expect(await cells(page, '0BC1')).toEqual(['1', '0BC1', 'Áo len bé', 'Đồ vải / Áo ấm', '2', '90.000']);
  await expect(chan(page)).toHaveText(['', '3 mặt hàng', '', '', '6', '252.000']);
  const cay = page.getByRole('complementary', { name: 'Danh mục' }), o = (name: string) => cay.getByRole('checkbox', { name });
  await expect(cay).toContainText('Chưa chọn (tất cả)');
  await o('Đồ vải').click();
  await expect(line(page)).toHaveCount(2);
  await expect(o('Áo ấm')).toBeChecked();
  await expect(o('Áo ấm')).toBeDisabled();
  await expect(cay).toContainText('1 nhóm đã chọn (gồm cả nhóm con: 3)');
  await o('Đồ vải').click();
  await cay.getByLabel('Tìm danh mục').fill('mu non');
  await expect(cay.getByRole('checkbox')).toHaveCount(1);
  await o('Mũ nón').click();
  await expect(line(page)).toHaveCount(1);
  await expect(line(page)).toContainText('0BC2');
  await cay.getByLabel('Tìm danh mục').fill('');
  await btn(page, 'Chọn tất cả').click();
  await expect(line(page)).toHaveCount(2); // hàng chưa phân nhóm không thuộc nhóm nào
  await btn(page, 'Bỏ chọn tất cả').click();
  await expect(line(page)).toHaveCount(3);

  let hoi = 0;
  page.on('request', (r) => { if (r.url().includes('/bao-cao/')) hoi++; });
  const cot = page.locator('.st-table thead tr').first().locator('th');
  await page.getByLabel('Kiểu hiển thị').selectOption('Hiển thị số lượng');
  await expect(cot).toHaveText(['STT', 'Mã hàng', 'Tên hàng', 'Nhóm', 'Số lượng']);
  await page.getByLabel('Kiểu hiển thị').selectOption('Hiển thị doanh thu');
  await expect(cot).toHaveText(['STT', 'Mã hàng', 'Tên hàng', 'Nhóm', 'Doanh thu']);
  const x = await file(page, 'Xuất Excel');
  expect([x.name, x.rows]).toEqual([`bao-cao-ban-hang-theo-danh-muc-${D1}-${D0}.xls`, [['STT', 'Mã hàng', 'Tên hàng', 'Nhóm', 'Doanh thu'], ['1', '0BC1', 'Áo len bé', 'Đồ vải / Áo ấm', '90000'], ['2', '0BC2', 'Mũ vải', 'Đồ vải / Mũ nón', '150000'], ['3', '0BC3', 'Kẹo dừa', '', '12000'], ['', 'Tổng 3 mặt hàng', '', '', '252000']]]);
  expect(hoi).toBe(0);
});

test('doanh số theo ngày: mặc định tháng này, chọn nhanh, mỗi ngày một dòng, tỉ trọng trên cả khoảng, lọc danh mục, Excel', async ({ page }) => {
  await baoCao(page, 'Doanh số theo ngày');
  await expect(page.getByLabel('Từ ngày')).toHaveValue(vn(`${D0.slice(0, 8)}01`));
  await expect(line(page)).toHaveCount(Number(D0.slice(8)));
  await btn(page, '7 ngày').click();
  await expect(btn(page, '7 ngày')).toHaveAttribute('aria-pressed', 'true');
  await expect(line(page)).toHaveCount(7);
  expect(await cells(page, vn(D0))).toEqual(['7', vn(D0), '4', '72.000', '28,57%']);
  expect(await cells(page, vn(D1))).toEqual(['6', vn(D1), '2', '180.000', '71,43%']);
  expect(await cells(page, vn(NGAY(2)))).toEqual(['5', vn(NGAY(2)), '0', '0', '0,00%']);
  await expect(chan(page)).toHaveText(['', '7 ngày', '6', '252.000', '100,00%']);
  await page.getByRole('checkbox', { name: 'Mũ nón' }).click();
  await expect(chan(page)).toHaveText(['', '7 ngày', '3', '150.000', '100,00%']);
  const x = await file(page, 'Xuất Excel');
  expect([x.name, x.rows.length, x.rows[7]]).toEqual([`bao-cao-doanh-so-theo-ngay-${NGAY(6)}-${D0}.xls`, 9, ['7', vn(D0), '3', '150000', '100,00%']]);
  await btn(page, 'Hôm nay').click();
  await expect(line(page)).toHaveCount(1);
  await btn(page, 'Tháng trước').click();
  const cuoi = new Date(Date.UTC(Number(D0.slice(0, 4)), Number(D0.slice(5, 7)) - 1, 0)).toISOString().slice(0, 10);
  await expect(page.getByLabel('Đến ngày')).toHaveValue(vn(cuoi));
  await expect(line(page)).toHaveCount(Number(cuoi.slice(8)));
  await expect(chan(page).nth(4)).toHaveText(/^(0|100),00%$/);
});
