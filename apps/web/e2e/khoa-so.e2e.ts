// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:02 PM Johnny Chu - Chu Hoàng Anh] P5-KSO — E2E khoá sổ: chủ đặt mốc ở Thiết lập, màn Gửi thuế báo mốc, đơn cũ hết nút gửi; bỏ khoá thì gửi được. API + PostgreSQL thật, nhà cung cấp là GIẢ LẬP.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { client, dialog, HANG, itemId, open } from './mau';

const CHU = 'chu-cua-hang@vi-du.test';
const noi = (issuer: string) => query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,einvoice_issuer}', to_jsonb($1::text)) WHERE code = 'e2e'`, [issuer]);
const xoa = () => query('DELETE FROM kiot_khoa_so');
const box = (p: Page) => p.getByTestId('einvoice'), nut = (p: Page, ten: string) => dialog(p).getByRole('button', { name: ten, exact: true });
test.beforeAll(async () => {
  await noi('kiot'); await xoa();
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
});
test.afterAll(async () => { await xoa(); await noi('none'); });

test('đặt mốc kèm lý do: màn Gửi thuế báo mốc, đơn lập trước mốc báo lý do và không có nút gửi; bỏ khoá thì gửi được', async ({ page, request }) => {
  const sale = await (await client(request))('/api/v1/kiot/ban-hang', { quay: 'THUE', lines: [{ line_key: '1', item_id: await itemId(HANG.ao.sku), qty: '1' }], payments: [{ method: 'TM', amount: '100000' }] });
  const { chi_nhanh, luc } = (await query(`SELECT q.chi_nhanh, to_char(s.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD"T"HH24:MI:SS') AS luc FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE s.sale_no = $1`, [sale.sale_no]))[0] as { chi_nhanh: string; luc: string };
  const ten = chi_nhanh || 'Quầy chưa gắn chi nhánh';
  await open(page, 'THUE', CHU);
  await page.goto('/#/thiet-lap/khoa-so');
  const dong = page.getByRole('row').filter({ has: page.getByLabel(`Mốc khoá sổ của ${ten}`) });
  await expect(dong).toContainText('Chưa khoá');
  await dong.getByLabel(`Mốc khoá sổ của ${ten}`).fill(luc);
  await dong.getByRole('button', { name: 'Khoá sổ' }).click();
  await dialog(page).getByLabel('Lý do').fill('chốt số liệu tháng');
  await dialog(page).getByRole('button', { name: /Khoá sổ/ }).click();
  await expect(dong).toContainText('Đã khoá đến');
  await expect(dong).toContainText('chốt số liệu tháng');

  await page.goto('/#/gui-thue');
  await expect(page.getByRole('alert').filter({ hasText: 'Đã KHOÁ SỔ đến' })).toContainText(luc.slice(11));
  await page.getByText(sale.sale_no!, { exact: true }).click();
  await expect(box(page).getByRole('alert')).toContainText(`${sale.sale_no} lập trước mốc này`);
  await expect(nut(page, 'Gửi thuế')).toHaveCount(0);
  await nut(page, 'Đóng').last().click();

  await page.goto('/#/thiet-lap/khoa-so');
  await dong.getByRole('button', { name: 'Bỏ khoá' }).click();
  await dialog(page).getByLabel('Lý do').fill('đã chốt xong');
  await dialog(page).getByRole('button', { name: /Bỏ khoá/ }).click();
  await expect(dong).toContainText('Chưa khoá');
  await page.goto('/#/gui-thue');
  await expect(page.getByRole('alert').filter({ hasText: 'Đã KHOÁ SỔ đến' })).toHaveCount(0);
  await page.getByText(sale.sale_no!, { exact: true }).click();
  await nut(page, 'Gửi thuế').click();
  await expect(box(page)).toHaveAttribute('data-state', 'done', { timeout: 15_000 });
});
