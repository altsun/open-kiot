// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:09 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-SS — E2E gắn số đã lập, sửa số và ngày hoá đơn trên API + PostgreSQL thật. Nhà cung cấp hoá đơn là GIẢ LẬP.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { client, dialog, HANG, itemId, open } from './mau';

const noi = (issuer: string) => query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,einvoice_issuer}', to_jsonb($1::text)) WHERE code = 'e2e'`, [issuer]);
const box = (p: Page) => p.getByTestId('einvoice'), fix = (p: Page) => p.getByRole('region', { name: 'Xử lý số hoá đơn' });
let sale = { sale_id: '', sale_no: '' };

test.beforeAll(async ({ request }) => {
  await noi('kiot');
  // hoá đơn ai đó đã lập tay trên trang của nhà cung cấp
  await query(`INSERT INTO kiot_einvoice_gia_lap (tenant_id, txn_id, n, request, invoice_date, tax_sent) SELECT id, gen_random_uuid(), 9000001, '{"gross":"100000"}', now()::date, true FROM tenants WHERE code = 'e2e'`);
  const post = await client(request);
  sale = await post('/api/v1/kiot/ban-hang', { quay: 'THUE', lines: [{ line_key: '1', item_id: await itemId(HANG.ao.sku), qty: '1' }], payments: [{ method: 'TM', amount: '100000' }] }) as unknown as typeof sale;
});
test.afterAll(() => noi('none'));

test('gắn số đã lập: số không có thì báo và thử lại được, có thật thì gắn; quản lý sửa số và ngày kèm lý do, nhật ký ghi lại', async ({ page }) => {
  await open(page, 'THUE', 'quan-ly@vi-du.test');
  await page.goto(`/#/gui-thue?don=${encodeURIComponent(sale.sale_id)}`);
  await expect(box(page)).toHaveAttribute('data-state', 'none');
  const attach = async (no: string) => {
    await fix(page).getByRole('button', { name: 'Gắn số đã lập' }).click();
    await fix(page).getByLabel('Số hoá đơn').fill(no);
    await fix(page).getByRole('button', { name: 'Tra và gắn số' }).click();
  };
  await attach('GIALAP8888888');
  await expect(box(page)).toHaveAttribute('data-state', 'issue_error', { timeout: 15_000 });
  await expect(box(page)).toContainText('Nhà cung cấp không tìm thấy hoá đơn');
  await attach('gialap9000001');
  await expect(box(page)).toHaveAttribute('data-state', 'done', { timeout: 15_000 });
  await expect(page.getByTestId('einvoice-no')).toContainText('GIALAP9000001');
  await fix(page).getByRole('button', { name: 'Sửa số hoặc ngày' }).click();
  await fix(page).getByLabel('Số hoá đơn').fill('C26TTT0000123');
  const save = fix(page).getByRole('button', { name: 'Lưu thay đổi' });
  await expect(save).toBeDisabled(); // chưa có lý do
  await fix(page).getByLabel('Lý do sửa').fill('Kế toán lập hoá đơn thay thế');
  await fix(page).getByLabel('Ngày hoá đơn').fill('2026-01-15');
  await save.click();
  await expect(page.getByTestId('einvoice-no')).toContainText('C26TTT0000123');
  await expect(page.getByTestId('einvoice-no')).toContainText('15/01/2026');
  await dialog(page).getByRole('button', { name: 'Nhật ký' }).click();
  await expect(page.getByRole('list', { name: 'Nhật ký' })).toContainText('GIALAP9000001 → C26TTT0000123');
});

test('thu ngân không thấy nút sửa số của hoá đơn đã có số', async ({ page }) => {
  await open(page, 'THUE');
  await page.goto(`/#/gui-thue?don=${encodeURIComponent(sale.sale_id)}`);
  await expect(box(page)).toHaveAttribute('data-state', 'done');
  await expect(fix(page)).toHaveCount(0);
});
