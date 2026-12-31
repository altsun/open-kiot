// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:27 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-CT — E2E chi tiết chứng từ ở màn Gửi thuế và nơi phát hành ở Thiết lập, trên API + PostgreSQL thật. Nhà cung cấp hoá đơn là GIẢ LẬP.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { client, dialog, HANG, HANG_RIENG, itemId, open } from './mau';
import { muc } from './menu';

const noi = (issuer: string) => query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,einvoice_issuer}', to_jsonb($1::text)) WHERE code = 'e2e'`, [issuer]);
const dong = (p: Page, no: string) => p.getByRole('row').filter({ hasText: no });
const CHU = 'chu-cua-hang@vi-du.test';
test.beforeAll(async () => {
  await noi('kiot');
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
});
test.afterAll(() => noi('none'));

test('bấm một dòng: đơn bán có giờ, khách, thu ngân, thanh toán và bill Z riêng; phiếu trả có đủ hàng khách trả; cột Ghi chú nói chứng từ liên quan', async ({ page, request }) => {
  const post = await client(request), z = HANG_RIENG.THUECT;
  await query('UPDATE kiot_hang_ban SET gui_thue = false WHERE item_id = $1', [await itemId(z.sku)]);
  const lines = [{ line_key: '1', item_id: await itemId(HANG.ao.sku), qty: '2' }, { line_key: '2', item_id: await itemId(z.sku), qty: '1', is_gift: true, manual_reason: 'Khách quen' }];
  const sale = await post('/api/v1/kiot/ban-hang', { quay: 'THUE', lines, payments: [{ method: 'TM', amount: '150000' }, { method: 'CK', amount: '50000' }] }) as unknown as { sale_id: string; sale_no: string };
  await open(page, 'THUE');
  await page.goto('/#/gui-thue');
  await expect(dong(page, sale.sale_no)).toContainText(`Có bill Z ${sale.sale_no}Z`);
  await page.getByText(sale.sale_no, { exact: true }).click();
  const phieu = dialog(page).getByRole('region', { name: 'Phiếu bán' });
  for (const chu of [sale.sale_no, 'Khách lẻ', 'Tiền mặt 150.000', 'Chuyển khoản 50.000', '200.000']) await expect(phieu).toContainText(chu);
  const billZ = dialog(page).getByRole('region', { name: `Bill Z ${sale.sale_no}Z` });
  await expect(billZ).toContainText(z.name);
  await expect(dialog(page).getByLabel(`Gửi thuế ${z.name}`)).toHaveCount(0); // không nằm ở bảng gửi thuế
  await expect(page.getByTestId('einvoice-total')).toContainText('200.000');

  await post(`/api/v1/kiot/hoa-don/don/${sale.sale_id}/phat-hanh`, { buyer: { name: '' } });
  const tra = await post('/api/v1/kiot/tra-hang', { quay: 'THUE', sale_no: sale.sale_no, lines: [{ line_key: '1', qty: '1' }], reason: 'Áo bị lỗi', refund_method: 'TM' }) as unknown as { return_no: string };
  await dialog(page).getByRole('button', { name: 'Đóng', exact: true }).last().click();
  await page.getByRole('button', { name: 'Làm mới' }).click();
  await expect(dong(page, tra.return_no)).toContainText(`Điều chỉnh cho đơn bán ${sale.sale_no}`);
  await page.getByText(tra.return_no, { exact: true }).click();
  const phieuTra = dialog(page).getByRole('region', { name: 'Phiếu trả' });
  for (const chu of [tra.return_no, sale.sale_no, 'Khách lẻ', HANG.ao.name, 'Áo bị lỗi', '100.000']) await expect(phieuTra).toContainText(chu);
});

test('Thiết lập > Nơi phát hành: chủ đổi kèm lý do, mục Gửi thuế trên đầu trang ẩn hiện ngay; thu ngân không đổi được', async ({ page, browser }) => {
  await open(page, 'THUE', CHU);
  await page.goto('/#/thiet-lap/hoa-don');
  const guiThue = muc(page, 'Gửi thuế'), o = page.getByRole('combobox', { name: 'Nơi phát hành' }), luu = page.getByRole('button', { name: 'Lưu', exact: true });
  const doi = async (issuer: string) => { await o.selectOption(issuer); await expect(luu).toBeDisabled(); await page.getByLabel('Lý do đổi').fill('đổi cách làm việc'); await luu.click(); await expect(page.getByRole('status').filter({ hasText: 'Đã đổi nơi phát hành' })).toBeVisible(); };
  await expect(o).toHaveValue('kiot');
  await expect(guiThue).toHaveCount(1);
  await doi('accounting');
  await expect(guiThue).toHaveCount(0);
  await page.reload();
  await expect(o).toHaveValue('accounting');
  await expect(guiThue).toHaveCount(0);
  await doi('kiot');
  await expect(guiThue).toHaveCount(1);
  const khac = await (await browser.newContext()).newPage();
  await open(khac, 'THUE');
  await khac.goto('/#/thiet-lap/hoa-don');
  await expect(khac.getByRole('button', { name: 'Lưu', exact: true })).toHaveCount(0);
  await khac.context().close();
});
