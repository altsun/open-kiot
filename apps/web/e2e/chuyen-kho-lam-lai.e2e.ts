// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:23 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-LAI — E2E phiếu đã xuất quay lại chờ duyệt, khôi phục phiếu bị từ chối, huỷ hết đề nghị chờ. Hai chi nhánh riêng của tệp này.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { client, dialog, HANG, itemId, open, vaoChiNhanh } from './mau';

const { mu } = HANG;
const ton = async () => Object.fromEntries((await query("SELECT kho, qty_base::float AS q FROM kiot_stock_balance WHERE tenant_id = 9001 AND kho IN ('KL1', 'KL2')")).map((r) => [r.kho, r.q]));
const nut = (p: Page, name: string) => dialog(p).last().getByRole('button', { name, exact: true }).last();
const tt = (p: Page) => p.getByTestId('ck-status');
async function man(page: Page, quay: string, cn: string) {
  await open(page, quay as never, 'quan-ly@vi-du.test');
  await page.getByRole('link', { name: 'Phiếu chuyển kho' }).click();
  await chon(page, cn);
}
const chon = async (page: Page, cn: string) => { const c = page.getByRole('combobox', { name: 'Chi nhánh', exact: true }); await vaoChiNhanh(page, cn, c); await c.selectOption(cn); };
test.beforeAll(async () => {
  await query("INSERT INTO kiot_quay (tenant_id, code, name, kho, chi_nhanh, created_by) VALUES (9001, 'LL1', 'Quầy LL1', 'KL1', 'CNL1', 'e2e'), (9001, 'LL2', 'Quầy LL2', 'KL2', 'CNL2', 'e2e')");
});
test.afterAll(() => query("UPDATE kiot_quay SET archived_at = now() WHERE tenant_id = 9001 AND code IN ('LL1', 'LL2')"));

test('phiếu đã xuất quay lại chờ duyệt, hàng về kho gửi; phiếu bị từ chối khôi phục thì bên nhận có đủ hàng; mỗi việc hỏi lại trước', async ({ page, request }) => {
  const chu = await client(request), item = await itemId(mu.sku), gui = (qty: string) => chu('/api/v1/kiot/chuyen-kho', { from_kho: 'KL1', from_branch: 'CNL1', to_kho: 'KL2', to_branch: 'CNL2', lines: [{ line_key: 'a', item_id: item, qty }] });
  await chu('/api/v1/kiot/ton-kho/kiem-ke', { kho: 'KL1', lines: [{ item_id: item, counted: '20' }] });
  const a = String((await gui('5')).transfer_no), b = String((await gui('3')).transfer_no); expect(await ton()).toMatchObject({ KL1: 12 });
  await man(page, 'LL1', 'CNL1');
  await page.locator('tr').filter({ hasText: a }).click();
  await dialog(page).getByRole('button', { name: 'Quay lại chờ duyệt' }).click();
  await expect(dialog(page).last()).toContainText('hàng trả lại tồn kho bên gửi'); expect(await ton()).toMatchObject({ KL1: 12 });
  await nut(page, 'Quay lại chờ duyệt').click();
  await expect(tt(page)).toHaveText('Nháp'); expect(await ton()).toMatchObject({ KL1: 17 });
  await expect(dialog(page).getByRole('button', { name: 'Quay lại chờ duyệt' })).toHaveCount(0);
  await nut(page, 'Đóng').click();

  await chon(page, 'CNL2');
  await expect(page.locator('tr').filter({ hasText: a })).toHaveCount(0); // bên nhận không còn thấy phiếu nháp
  await page.locator('tr').filter({ hasText: b }).click();
  await dialog(page).getByRole('button', { name: 'Từ chối nhận' }).click(); await nut(page, 'Từ chối nhận').click();
  await expect(tt(page)).toHaveText('Bị từ chối'); expect(await ton()).toMatchObject({ KL1: 20 });
  await dialog(page).getByRole('button', { name: 'Khôi phục phiếu' }).click();
  await expect(dialog(page).last()).toContainText('Nhận lại đủ hàng trên phiếu');
  await nut(page, 'Khôi phục phiếu').click();
  await expect(tt(page)).toHaveText('Đã nhận'); expect(await ton()).toEqual({ KL1: 17, KL2: 3 });
});

test('huỷ hết đề nghị chờ của chi nhánh: phải ghi lý do, báo số đã huỷ; thu ngân không có nút', async ({ page, request, browser }) => {
  const chu = await client(request), item = await itemId(mu.sku);
  for (const _ of [1, 2]) await chu('/api/v1/kiot/de-nghi-chuyen', { chi_nhanh: 'CNL1', to_chi_nhanh: 'CNL2', lines: [{ line_key: 'a', item_id: item, qty: '1' }] });
  await man(page, 'LL1', 'CNL1');
  await expect(page.locator('tbody tr').filter({ hasText: 'Chờ duyệt' })).toHaveCount(2);
  await page.getByRole('button', { name: 'Huỷ hết đề nghị chờ' }).click();
  await nut(page, 'Huỷ hết đề nghị chờ').click();
  await expect(dialog(page).last()).toContainText('Ghi lý do, ít nhất 5 ký tự.');
  await dialog(page).last().getByLabel('Lý do huỷ').fill('đề nghị thử');
  await nut(page, 'Huỷ hết đề nghị chờ').click();
  await expect(page.getByText('Đã huỷ 2 đề nghị đang chờ.')).toBeVisible();
  await expect(page.locator('tbody tr').filter({ hasText: 'Chờ duyệt' })).toHaveCount(0);
  expect(await query("SELECT status, close_reason, count(*)::int AS n FROM kiot_de_nghi_chuyen WHERE from_branch = 'CNL1' GROUP BY 1, 2")).toEqual([{ status: 'cancelled', close_reason: 'đề nghị thử', n: 2 }]);
  const tn = await (await browser.newContext()).newPage(); await open(tn, 'LL1' as never, 'lan@vi-du.test');
  await tn.getByRole('link', { name: 'Phiếu chuyển kho' }).click(); await chon(tn, 'CNL1');
  await expect(tn.getByRole('button', { name: 'Tạo đề nghị' })).toBeVisible();
  await expect(tn.getByRole('button', { name: 'Huỷ hết đề nghị chờ' })).toHaveCount(0);
  await tn.context().close();
});
