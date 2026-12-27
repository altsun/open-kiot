// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:03 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-HAN — E2E màn Hàng sắp hết hạn trên API + PostgreSQL thật: mức gấp, khoảng ngày, lọc cột, từng lô, Excel.
// [2026-12-27 11:34 PM Johnny Chu - Chu Hoàng Anh] L4-HCL — hàng nhóm chiến lược đứng trước, nút lọc theo nhóm.
import { expect, test } from '@playwright/test';
import { btn, file, kho, line, TODAY } from './kho-mau';
import { client, dialog } from './mau';

const ngay = (n: number) => { const d = new Date(`${TODAY}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const vn = (n: number) => ngay(n).split('-').reverse().join('/');
const id: Record<string, string> = {};
test.beforeAll(async ({ request }) => {
  const post = await client(request);
  for (const [sku, name] of [['0HAN1', 'Sữa chua uống'], ['0HAN2', 'Phô mai lát'], ['0HAN3', 'Bột ăn dặm'], ['0HAN4', 'Bình nước']] as const) { const d = await post('/api/v1/catalog/item', { code: sku, name, uom: 'Hộp' }); id[sku] = String(d.item_id ?? d.id); }
  await post('/api/v1/kiot/gia', { item_id: id['0HAN1'], unit: 'Hộp', kho: '', gia: '32000' });
  await post('/api/v1/kiot/ton-kho/kiem-ke', { kho: 'KH', lines: [
    { item_id: id['0HAN1'], counted: '30', lots: [{ lot_no: 'L-MOI', exp_date: ngay(12), qty: '18' }, { lot_no: 'L-CU', exp_date: ngay(-2), qty: '5' }, { lot_no: 'L-CHUNG', exp_date: null, qty: '7' }] },
    { item_id: id['0HAN2'], counted: '4.5', lots: [{ lot_no: 'PM1', exp_date: ngay(7), qty: '4.5' }] },
    { item_id: id['0HAN3'], counted: '9', lots: [{ lot_no: 'BA1', exp_date: ngay(40), qty: '9' }] },
    { item_id: id['0HAN4'], counted: '3' }] });
});

test('hàng sắp hết hạn: tô theo ngày còn lại, chọn khoảng ngày, lọc cột, xem từng lô, Excel theo phần đang hiện', async ({ page }) => {
  await kho(page, 'Hàng sắp hết hạn', 'HANA', 'CNH');
  const dem = page.getByTestId('hh-count'), hang = (s: string) => line(page, s);
  await expect(dem).toHaveText('4 mặt hàng · 46,5 sản phẩm');
  await expect(hang('0HAN1').locator('td')).toHaveText(['4', '0HAN1', 'Sữa chua uống', '32.000đ', '30', '-', `${vn(-2)} Đã quá hạn 2 ngày`]);
  await expect(hang('0HAN1').locator('td').last()).toHaveAttribute('data-hot', 'hot');
  await expect(hang('0HAN2').locator('td').last()).toHaveAttribute('data-hot', 'hot');
  await expect(hang('0HAN3').locator('td').last()).not.toHaveAttribute('data-hot');
  await expect(hang('0HAN4')).toContainText('Không có hạn dùng');
  await page.getByRole('combobox', { name: 'Hạn dùng', exact: true }).selectOption({ label: 'Có hạn dùng' });
  await expect(dem).toHaveText('3 mặt hàng · 36,5 sản phẩm'); // phần không hạn của 0HAN1 không tính
  await page.getByLabel('Còn hạn trong').selectOption('7');
  await expect(dem).toHaveText('2 mặt hàng · 9,5 sản phẩm');
  await page.getByLabel('Còn hạn trong').selectOption('0');
  await page.getByRole('combobox', { name: 'Hạn dùng', exact: true }).selectOption({ label: 'Tất cả' });
  await expect(dem).toHaveText('4 mặt hàng · 46,5 sản phẩm');

  await hang('0HAN1').click();
  const lo = dialog(page).locator('tbody tr');
  await expect(lo).toHaveCount(3);
  await expect(lo.nth(0).locator('td')).toHaveText(['L-CU', vn(-2), 'Đã quá hạn 2 ngày', '5']);
  await expect(lo.nth(1).locator('td')).toHaveText(['L-MOI', vn(12), 'Còn 12 ngày', '18']);
  await expect(lo.nth(1).locator('td').nth(2)).toHaveAttribute('data-hot', 'warm');
  await expect(lo.nth(2).locator('td')).toHaveText(['L-CHUNG', '-', 'Không có hạn dùng', '7']);
  await dialog(page).getByRole('button', { name: 'Đóng', exact: true }).last().click();

  await page.getByLabel('Lọc Hạn dùng').fill('qua han');
  await expect(dem).toHaveText('1 mặt hàng · 30 sản phẩm');
  const f = await file(page, 'Xuất Excel');
  expect(f.name).toMatch(/^thong-ke-san-pham-han-dung-\d{12}\.xls$/);
  expect(f.rows).toEqual([['STT', 'Mã hàng', 'Tên hàng', 'ĐVT CB', 'Giá bán', 'Số lô', 'Hạn dùng', 'Còn lại', 'Số lượng', 'Tồn max'],
    ['1', '0HAN1', 'Sữa chua uống', 'Hộp', '32000', 'L-CU', vn(-2), '-2', '5', ''], ['2', '0HAN1', 'Sữa chua uống', 'Hộp', '32000', 'L-MOI', vn(12), '12', '18', ''], ['3', '0HAN1', 'Sữa chua uống', 'Hộp', '32000', 'L-CHUNG', '', '', '7', '']]);
  await page.getByLabel('Lọc Mã hàng').fill('khong co');
  await expect(page.locator('.st-table tbody')).toContainText('Không có dòng khớp bộ lọc cột.');
  await btn(page, 'Xuất Excel').click();
  await expect(page.getByRole('alert')).toHaveText('Không có dòng nào để xuất.');
  await btn(page, 'Xoá bộ lọc cột').click();
  await expect(dem).toHaveText('4 mặt hàng · 46,5 sản phẩm');
});

test('hàng nhóm chiến lược đứng trước theo thứ tự nhóm; bấm nhóm để lọc, bấm nhiều nhóm; xoá bộ lọc thì hiện lại hết', async ({ page, request }) => {
  const post = await client(request);
  for (const [ma, ten, duong_dan] of [['HCL-S', 'Sữa chiến lược', '1/01'], ['HCL-P', 'Phô mai', '1/02']]) await post('/api/v1/kiot/nhom-chien-luoc', { ma, ten, duong_dan });
  await post('/api/v1/kiot/hang-ban', { item_id: id['0HAN1'], tax_code: 'R08', nhom_cl: 'HCL-S' }); await post('/api/v1/kiot/hang-ban', { item_id: id['0HAN2'], tax_code: 'R08', nhom_cl: 'HCL-P' });
  await kho(page, 'Hàng sắp hết hạn', 'HANA', 'CNH');
  const ma = page.locator('.st-table tbody tr td:nth-child(2)'), nhom = page.getByRole('group', { name: 'Nhóm hàng chiến lược' }), nut = (n: string) => nhom.getByRole('button', { name: n });
  await expect(ma).toHaveText(['0HAN1', '0HAN2', '0HAN4', '0HAN3']);
  await expect(nhom.getByRole('button')).toHaveText(['HCL-S - Sữa chiến lược (1)', 'HCL-P - Phô mai (1)']);
  await nut('HCL-P').click();
  await expect(nut('HCL-P')).toHaveAttribute('aria-pressed', 'true');
  await expect(ma).toHaveText(['0HAN2']);
  await nut('HCL-S').click();
  await expect(ma).toHaveText(['0HAN1', '0HAN2']);
  await nut('HCL-P').click();
  await expect(ma).toHaveText(['0HAN1']);
  await btn(page, 'Xoá bộ lọc cột').click();
  await expect(ma).toHaveText(['0HAN1', '0HAN2', '0HAN4', '0HAN3']);
});
