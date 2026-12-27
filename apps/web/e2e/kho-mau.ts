// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:26 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — dữ liệu và thao tác chung của E2E nhóm màn Kho.
import fs from 'node:fs';
import { expect, type APIRequestContext, type Download, type Locator, type Page } from '@playwright/test';
import { query } from './csdl';
import { client, open } from './mau';

export const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
export const VN = TODAY.split('-').reverse().join('/'), GON = TODAY.replaceAll('-', '');
export const line = (p: Page, ...co: string[]) => co.reduce((l, x) => l.filter({ hasText: x }), p.locator('.st-table tbody tr'));
export const cells = async (p: Page, ...co: string[]) => (await line(p, ...co).locator('td').allTextContents()).map((x) => x.trim());
export const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
export const count = (p: Page) => p.getByTestId('st-count');
export async function file(p: Page, name: string, tu: Page | Locator = p): Promise<{ name: string; rows: string[][] }> {
  const wait = p.waitForEvent('download');
  await tu.getByRole('button', { name, exact: true }).click();
  return read(await wait);
}
export async function read(d: Download) {
  const text = fs.readFileSync((await d.path())!, 'utf8');
  const rows = [...text.matchAll(/<tr>(.*?)<\/tr>/g)].map((r) => [...r[1]!.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((c) => c[1]!));
  return { name: d.suggestedFilename(), rows };
}
export async function kho(page: Page, tab?: string, quay: Parameters<typeof open>[1] = 'KHOA', chiNhanh = 'CNK', email?: string) {
  await open(page, quay, email);
  await page.getByRole('link', { name: 'Kho', exact: true }).click();
  const pick = btn(page, chiNhanh);
  await expect(pick.or(count(page))).toBeVisible();
  if (await pick.isVisible()) await pick.click();
  await expect(count(page)).toBeVisible();
  if (!tab) return;
  await page.getByRole('link', { name: tab }).click();
  await expect(page.getByRole('link', { name: tab })).toHaveAttribute('aria-current', 'page'); // bảng của màn trước chưa gỡ thì đọc nhầm số
}

/** Chi nhánh CNK hai kho; tồn đầu có từ hôm kia, hôm nay bán 3 và chuyển kho 30. Trả số đơn bán. */
export async function seed(request: APIRequestContext): Promise<string> {
  const post = await client(request), id: Record<string, string> = {};
  for (const [sku, name, uom] of [['0KHO1', 'Nước dừa hộp', 'Hộp'], ['0KHO2', 'Bánh gạo', 'Gói'], ['0KHO3', 'Kẹo dẻo', 'Gói']] as const) {
    const d = await post('/api/v1/catalog/item', { code: sku, name, uom });
    id[sku] = String(d.item_id ?? d.id);
    await post('/api/v1/kiot/hang-ban', { item_id: id[sku], tax_code: 'R08' });
    await post('/api/v1/kiot/gia', { item_id: id[sku], unit: uom, kho: '', gia: '10000' });
  }
  await post(`/api/v1/catalog/item/${id['0KHO1']}/units`, { item_id: id['0KHO1'], unit: 'Thùng', ratio: 24 });
  await post(`/api/v1/catalog/item/${id['0KHO1']}/codes`, { kind: 'alias', code: 'DUA-HOP' });
  for (const [code, name, sku] of [['NUOC', 'Nước uống', '0KHO1'], ['BANH', 'Bánh kẹo', '0KHO2']] as const) {
    await query(`WITH g AS (INSERT INTO cc_categories (tenant_id, kind, code, name, created_by) VALUES (9001, 'group', $1, $2, 'e2e') RETURNING id) UPDATE cc_items SET category_id = (SELECT id FROM g) WHERE id = $3`, [code, name, id[sku]]);
  }
  await post('/api/v1/kiot/ton-kho/kiem-ke', { kho: 'KKA', lines: [{ item_id: id['0KHO1'], counted: '100' }, { item_id: id['0KHO2'], counted: '1500.125' }, { item_id: id['0KHO3'], counted: '7' }] });
  // tồn đầu có từ hôm kia; hôm nay chỉ bán, chuyển kho
  await query(`SET session_replication_role = replica; UPDATE kiot_stock_move SET created_at = now() - interval '2 days' WHERE kho = 'KKA'; SET session_replication_role = DEFAULT`);
  const ban = (await post('/api/v1/kiot/ban-hang', { quay: 'KHOA', lines: [{ line_key: 'a', item_id: id['0KHO1'], unit: 'Hộp', qty: '3' }], payments: [{ method: 'TM', amount: '30000' }] })).sale_no!;
  await post('/api/v1/kiot/chuyen-kho', { from_kho: 'KKA', to_kho: 'KKB', lines: [{ line_key: 'a', item_id: id['0KHO1'], qty: '30' }] });
  await query(`INSERT INTO kiot_dinh_muc (tenant_id, kho, item_id, max_qty, doc_ref, updated_by) VALUES (9001, 'KKA', $1, 50, 'E2E', 'e2e')`, [id['0KHO1']]);
  return ban;
}
