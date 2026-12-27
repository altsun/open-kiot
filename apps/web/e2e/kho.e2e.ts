// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:26 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — E2E Báo cáo tồn kho, Sổ kho, Thẻ kho trên API + PostgreSQL thật: một chi nhánh hai kho, bán, chuyển kho, kiểm kê.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { btn, cells, count, file, GON, kho, line, seed, TODAY, VN } from './kho-mau';
import { client, dialog } from './mau';

let ban = '';
test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ request }) => { ban = await seed(request); });

test('báo cáo tồn: chọn chi nhánh một lần, mỗi mã một dòng theo kho với đủ cột; lọc cột, chọn kho, chọn nhóm hàng; tổng và số mặt hàng theo phần đang hiện', async ({ page }) => {
  await kho(page);
  await expect(count(page)).toHaveText('3 mặt hàng');
  await expect(page.locator('.st-table thead tr').first().locator('th')).toHaveText(['STT', 'Mã hàng', 'Tên hàng', 'Kho', 'Alias', 'Số lượng (ĐVT nhỏ nhất)', 'SL theo ĐVT bán', 'Giá bán', 'SL đi đường', 'Tồn max', 'SL cần nhập', 'ĐVT CB']);
  expect(await cells(page, '0KHO1', 'KKA')).toEqual(['1', '0KHO1', 'Nước dừa hộp', 'KKA', 'DUA-HOP', '67', '2 Thùng (+19 Hộp lẻ)', '10.000đ', '0', '50', '-17', 'Hộp']);
  expect(await cells(page, '0KHO1', 'KKB')).toEqual(['2', '0KHO1', 'Nước dừa hộp', 'KKB', 'DUA-HOP', '30', '1 Thùng (+6 Hộp lẻ)', '10.000đ', '0', '-', '-', 'Hộp']);
  await expect(page.locator('.st-table tfoot')).toContainText('1.604,125');

  await page.getByLabel('Lọc Tên hàng').fill('banh GAO');
  await expect(count(page)).toHaveText('1 mặt hàng');
  await expect(line(page)).toHaveCount(1);
  await page.getByLabel('Lọc Tên hàng').fill('');
  for (const [o, chu, n] of [['Lọc Mã hàng', '0kho3', 1], ['Lọc Kho', 'kkb', 1], ['Lọc Alias', 'dua', 2], ['Lọc ĐVT CB', 'goi', 2]] as const) {
    await page.getByLabel(o).fill(chu);
    await expect(line(page)).toHaveCount(n);
    await page.getByLabel(o).fill('');
  }
  await page.getByLabel('Lọc Alias').fill('khong co');
  await expect(page.locator('.st-table tbody')).toContainText('Không có dữ liệu tồn kho.');
  await page.getByLabel('Lọc Alias').fill('');
  await page.getByLabel('Kho đang xem').selectOption('KKB');
  await expect(line(page)).toHaveCount(1);
  await expect(page.locator('.st-table tfoot')).toContainText('Tổng cộng (kho đang chọn)');
  await page.getByLabel('Kho đang xem').selectOption('Tất cả kho');

  const nhom = page.getByRole('complementary', { name: 'Nhóm hàng' });
  await nhom.getByLabel('Tìm tên nhóm hàng').fill('banh');
  await expect(nhom.getByRole('checkbox')).toHaveCount(1);
  await nhom.getByRole('checkbox', { name: 'Bánh kẹo' }).check();
  await expect(line(page)).toHaveCount(1);
  await expect(line(page)).toContainText('0KHO2');
  await nhom.getByLabel('Tìm tên nhóm hàng').fill('');
  await nhom.getByRole('button', { name: 'Chọn tất cả' }).click();
  await expect(nhom).toContainText('2 nhóm đã chọn');
  await expect(line(page)).toHaveCount(3);
  await nhom.getByRole('button', { name: 'Bỏ chọn tất cả' }).click();
  await expect(line(page)).toHaveCount(4);
});

test('kiểm đặc biệt lấy số mới, chỉ mã có phát sinh, tải danh sách kiểm; kiểm tổng lấy tồn mới nhất rồi xuất đủ mã; không có dòng thì báo', async ({ page, request }) => {
  await kho(page);
  const post = await client(request), id = String((await query("SELECT id FROM cc_items WHERE code = '0KHO1'"))[0]!.id);
  const sell = () => post('/api/v1/kiot/ban-hang', { quay: 'KHOA', lines: [{ line_key: 'a', item_id: id, unit: 'Hộp', qty: '1' }], payments: [{ method: 'TM', amount: '10000' }] });
  await sell(); // bán sau khi màn đã mở
  const s = await file(page, 'Kiểm đặc biệt');
  expect(s.name).toBe(`kiem-dac-biet-${GON}.xls`);
  expect(s.rows[0]).toEqual([`KIỂM ĐẶC BIỆT: mã có phát sinh ở sổ kho ngày ${VN}`]);
  expect(s.rows.slice(2)).toEqual([['1', '0KHO1', 'Nước dừa hộp', 'KKA', '66', '2 Thùng (+18 Hộp lẻ)', 'Xuất NB 30 · Xuất bán 4', ''], ['2', '0KHO1', 'Nước dừa hộp', 'KKB', '30', '1 Thùng (+6 Hộp lẻ)', 'Nhập NB 30', '']]);
  const khung = page.getByTestId('st-special');
  await expect(khung).toContainText('1 mã có phát sinh ở sổ kho ngày');
  await expect(line(page)).toHaveCount(2);
  await sell();
  expect((await file(page, 'Lấy mới và tải lại Excel')).rows[2]!.slice(4, 5)).toEqual(['65']);
  await btn(page, 'Xem tất cả mã').click();
  await expect(line(page)).toHaveCount(4);

  const tu = new Date(Date.parse(TODAY) - 2 * 86_400_000).toISOString().slice(0, 10); // ngày kiểm kê đầu
  await page.getByLabel('Từ ngày').fill(tu.split('-').reverse().join('/'));
  await page.keyboard.press('Tab');
  const ky = await file(page, 'Kiểm đặc biệt');
  expect([ky.name, ky.rows.slice(2).map((r) => [r[1], r[3]])]).toEqual([`kiem-dac-biet-${tu.replaceAll('-', '')}-${GON}.xls`, [['0KHO1', 'KKA'], ['0KHO1', 'KKB'], ['0KHO2', 'KKA'], ['0KHO3', 'KKA']]]);
  await expect(khung).toContainText('3 mã có phát sinh');
  await btn(page, 'Hôm nay').click();
  await btn(page, 'Xem tất cả mã').click();

  await page.getByRole('checkbox', { name: 'Bánh kẹo' }).check();
  await btn(page, 'Kiểm đặc biệt').click();
  await expect(page.getByRole('status')).toHaveText('Không có mã nào để xuất. Kiểm tra lại kho và nhóm hàng đang chọn.');
  await page.getByRole('checkbox', { name: 'Bánh kẹo' }).uncheck();
  await page.route('**/ton-kho/phat-sinh*', (r) => r.fulfill({ json: { ok: true, data: { from: TODAY, to: TODAY, khos: [], items: [] } } }));
  await btn(page, 'Kiểm đặc biệt').click();
  await expect(page.getByRole('status')).toContainText('Không có mã hàng nào phát sinh ở sổ kho ngày');
  await page.unroute('**/ton-kho/phat-sinh*');
  let tai = 0;
  page.on('download', () => tai++);
  await page.route('**/ton-kho/bao-cao*', (r) => r.abort('connectionreset'));
  await btn(page, 'Kiểm đặc biệt').click();
  await expect(page.getByText('Chưa xuất danh sách kiểm đặc biệt.')).toBeVisible();
  await expect(page.getByText('màn đang hiện số cũ')).toBeVisible();
  expect(tai).toBe(0);
  await page.unroute('**/ton-kho/bao-cao*');

  await sell();
  await btn(page, 'Kiểm tổng cửa hàng').click();
  await expect(page.getByRole('status')).toContainText('Đã lấy tồn mới nhất của toàn bộ mã.');
  const day = await file(page, 'Xuất đầy đủ');
  expect(day.name).toMatch(/^bao-cao-ton-kho-\d{12}\.xls$/);
  expect(day.rows.slice(1).map((r) => [r[1], r[3], r[5]])).toEqual([['0KHO1', 'KKA', '64'], ['0KHO1', 'KKB', '30'], ['0KHO2', 'KKA', '1500.125'], ['0KHO3', 'KKA', '7']]);
  await page.getByLabel('Lọc Mã hàng').fill('khong co');
  await btn(page, 'Xuất đầy đủ').click();
  await expect(page.getByRole('status')).toHaveText('Không có dòng nào để xuất.');
});

test('sổ kho theo mặt hàng: cột trong kỳ, đổi kỳ, chọn kho, lọc cột, Excel; bấm dòng mở thẻ kho của đúng mã', async ({ page }) => {
  await kho(page, 'Sổ kho theo mặt hàng');
  await expect(line(page, '0KHO1', 'KKA')).toBeVisible();
  expect(await cells(page, '0KHO1', 'KKA')).toEqual(['1', '0KHO1', 'Nước dừa hộp', 'KKA', '100', '0', '0', '0', '30', '6', '0', '0', '0', '0', '64', 'Hộp']);
  expect((await cells(page, '0KHO1', 'KKB')).slice(4)).toEqual(['0', '0', '0', '30', '0', '0', '0', '0', '0', '0', '30', 'Hộp']);
  await expect(page.getByRole('columnheader', { name: 'Nhập khách trả' })).toHaveAttribute('title', /Xuất bán là số bán chưa trừ hàng trả/);
  await page.getByLabel('Từ ngày').fill('01/01/2026');
  await page.keyboard.press('Tab');
  await expect(line(page, '0KHO1', 'KKA').locator('td').nth(4)).toHaveText('0');
  await expect(line(page, '0KHO1', 'KKA').locator('td').nth(13)).toHaveText('100');
  await btn(page, 'Hôm nay').click();
  await expect(line(page, '0KHO1', 'KKA').locator('td').nth(4)).toHaveText('100');
  await page.getByLabel('Kho đang xem').selectOption('KKB');
  await expect(line(page)).toHaveCount(1);
  await page.getByLabel('Kho đang xem').selectOption('Tất cả kho');
  for (const [o, chu, n] of [['Lọc Mã hàng', '0kho2', 1], ['Lọc Tên hàng', 'keo', 1], ['Lọc Kho', 'kkb', 1], ['Lọc ĐVT CB', 'hop', 2]] as const) {
    await page.getByLabel(o).fill(chu);
    await expect(line(page)).toHaveCount(n);
    await page.getByLabel(o).fill('');
  }
  const f = await file(page, 'Xuất Excel');
  expect(f.name).toMatch(new RegExp(`^so-kho-theo-mat-hang-${TODAY}-${TODAY}-\\d{12}\\.xls$`));
  expect(f.rows[1]!.slice(1, 5)).toEqual(['0KHO1', 'Nước dừa hộp', 'KKA', '100']);
  expect(f.rows).toHaveLength(5);
  await page.getByLabel('Lọc Mã hàng').fill('khong co');
  await btn(page, 'Xuất Excel').click();
  await expect(page.getByRole('status')).toHaveText('Không có dòng nào để xuất.');
  await page.getByLabel('Lọc Mã hàng').fill('');
  await query(`UPDATE cc_items SET name = 'Nước dừa hộp to' WHERE code = '0KHO1'`);
  await btn(page, 'Làm mới').click();
  await expect(line(page, 'Nước dừa hộp to')).toHaveCount(2);

  await line(page, '0KHO2').click();
  await expect(page).toHaveURL(/#\/kho\/the\?ma=0KHO2$/);
  await expect(page.getByRole('region', { name: 'Thông tin mã hàng' })).toContainText('Bánh gạo');
  await expect(page.getByTestId('st-closing')).toHaveText('1.500,125');
});

test('thẻ kho: chưa chọn thì nhắc; tìm theo tên hoặc mã; tồn đầu, từng lần ghi, tồn lũy kế khớp tồn cuối; mở phiếu gốc; F5 giữ mã; Excel', async ({ page }) => {
  await kho(page, 'Thẻ kho chi tiết');
  await expect(page.getByText('Chọn mã hàng để xem lịch sử.')).toBeVisible();
  await btn(page, 'Xuất Excel').click();
  await expect(page.getByRole('status')).toHaveText('Chưa có thẻ kho để xuất.');
  const o = page.getByRole('combobox', { name: 'Tìm mã hàng' });
  await o.fill('khong co ma nay');
  await expect(page.getByRole('listbox')).toContainText('Không tìm thấy sản phẩm.');
  await o.fill('Kẹo dẻo');
  await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(1);
  await expect(page.getByRole('listbox').getByRole('option')).toContainText('Mã: 0KHO3 · ĐVT: Gói · Tồn: 7');
  await page.getByRole('listbox').getByRole('option').click();
  await expect(page.getByText('Đã chọn: 0KHO3')).toBeVisible();
  await expect(page.locator('.st-table')).toContainText('Không có giao dịch trong kỳ.');
  await o.fill('0kho1'); // máy quét: chữ và Enter tới cùng lúc, danh sách còn là của lần gõ trước
  await o.press('Enter');
  await expect(page.getByText('Đã chọn: 0KHO1')).toBeVisible();

  await expect(page.getByTestId('st-opening')).toHaveText('100');
  await expect(page.getByTestId('st-closing')).toHaveText('94');
  await expect(page.getByRole('list', { name: 'Tồn theo kho' }).getByRole('listitem')).toHaveText(['KKA: đầu kỳ 100 · cuối kỳ 64', 'KKB: đầu kỳ 0 · cuối kỳ 30']);
  await expect(line(page).first()).toContainText('Tồn đầu kỳ');
  const r = await cells(page, ban);
  expect([r[2], r[3], r[4], r[5], r[6], r[7]]).toEqual(['KKA', ban, 'Xuất bán', '', '3', '97']);
  await expect(line(page).last().locator('td').last()).toHaveText('94');
  await line(page, ban).click();
  await expect(dialog(page)).toContainText(`Phiếu ${ban}`);
  await expect(dialog(page)).toContainText('Loại phiếu: Đơn bán');
  await expect(dialog(page).getByRole('table', { name: 'Dòng hàng của phiếu' }).locator('tbody td')).toHaveText(['1', '0KHO1', /Nước dừa hộp/, '3', 'Hộp']);
  await dialog(page).getByRole('button', { name: 'Đóng' }).last().click();
  await expect(dialog(page)).toHaveCount(0);

  const f = await file(page, 'Xuất Excel');
  expect(f.name).toMatch(new RegExp(`^the-kho-chi-tiet-0KHO1-${TODAY}-${TODAY}-\\d{12}\\.xls$`));
  expect(f.rows[1]).toEqual(['', '', '', '', 'Tồn đầu kỳ', '', '', '100']);
  expect(f.rows.at(-1)!.at(-1)).toBe('94');
  await btn(page, 'Làm mới').click();
  await page.reload();
  await page.getByRole('button', { name: 'CNK', exact: true }).or(page.getByText('Đã chọn: 0KHO1')).first().waitFor();
  await expect(page.getByTestId('st-closing')).toHaveText('94');
  await expect(page.getByRole('link', { name: 'Thẻ kho chi tiết' })).toHaveAttribute('aria-current', 'page');
});
