// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:17 AM Johnny Chu - Chu Hoàng Anh] L2-BH10 — E2E phiếu bán kế toán lập ở màn Đơn hàng: dòng mờ, không cộng, lọc nguồn, chỉ xem, bán tiếp, hỏi hỏng vẫn thấy đơn quầy. API và CSDL thật; bản sao phiếu gieo thẳng vào bảng (việc kéo về có test riêng ở apps/api/test/don-ke-toan.test.ts).
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { client, dialog, HANG, itemId, KHACH, open } from './mau';

const TENANT = 9001;
let sale = '';
const row = (p: Page, no: string) => p.locator('.ks-orders tbody tr').filter({ hasText: no });
const source = (p: Page) => p.locator('.ks-filters').getByLabel('Nguồn bán');
const seed = (id: string, no: string, partner: string, name: string) => query(`INSERT INTO kiot_ban_ke_toan (tenant_id, doc_id, doc_no, doc_date, chi_nhanh, created_at, partner_code, partner_name, before_tax, tax, total, paid, payments, lines, note)
  VALUES ($1, $2, $3, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'CNPKT', now(), $4, $5, 90000, 7200, 97200, 50000, '[{"method":"TM","amount":"50000"}]',
  '[{"line_key":"1","sku":"KG-KT","name":"Khăn kế toán","unit":"Gói","qty":"2","unit_price":"54000","discount":"10800","gross":"97200","is_gift":false}]', 'giao chiều')`, [TENANT, id, no, partner, name]);

test.beforeAll(async ({ request }) => {
  await query("UPDATE kiot_quay SET chi_nhanh = 'CNPKT' WHERE tenant_id = $1 AND code = 'PHKT'", [TENANT]);
  sale = (await (await client(request))('/api/v1/kiot/ban-hang', { quay: 'PHKT', lines: [{ line_key: 'a', item_id: await itemId(HANG.khan.sku), unit: 'Gói', qty: '2' }], payments: [{ method: 'TM', amount: '70000' }] })).sale_no!;
  await query("INSERT INTO kiot_ban_ke_toan_moc (tenant_id, remote, tried_at, ok_at, full_at, covered_from) VALUES ($1, 'e2e', now(), now(), now(), (now() - interval '91 days')::date) ON CONFLICT (tenant_id) DO UPDATE SET problem = '', covered_from = EXCLUDED.covered_from", [TENANT]);
  await seed('pkt-1', 'BL-KT-0001', KHACH.code, KHACH.name); await seed('pkt-2', 'BL-KT-0002', 'KH-LA', 'Khách lạ');
});
test.afterAll(async () => { for (const x of ['kiot_ban_ke_toan', 'kiot_ban_ke_toan_moc']) await query(`DELETE FROM ${x} WHERE tenant_id = $1`, [TENANT]); });
const go = async (p: Page) => { await open(p, 'PHKT'); await p.getByRole('link', { name: 'Đơn hàng' }).click(); await expect(row(p, 'BL-KT-0001')).toBeVisible(); };

test('phiếu kế toán hiện mờ cạnh đơn của quầy, không cộng vào chân bảng; lọc riêng nguồn Kế toán; trạng thái khác Hoàn tất thì không có', async ({ page }) => {
  await go(page);
  await expect(row(page, 'BL-KT-0001')).toHaveClass(/ks-ledger-row/);
  await expect(row(page, sale)).not.toHaveClass(/ks-ledger-row/);
  await expect(page.locator('.ks-orders')).toContainText('1 đơn · 2 phiếu kế toán (không cộng)');
  for (const [id, text] of [['orders-total', '70.000'], ['orders-paid', '70.000'], ['orders-unpaid', '0']]) await expect(page.getByTestId(id!)).toHaveText(text!);
  await expect(row(page, 'BL-KT-0001').locator('td[data-l="Nợ"]')).toHaveText('47.200');
  await source(page).selectOption({ label: 'Kế toán' });
  await expect(row(page, sale)).toHaveCount(0);
  await expect(row(page, 'BL-KT-0002')).toBeVisible();
  await source(page).selectOption('');
  await page.locator('.ks-filters').getByLabel('Trạng thái').selectOption('cancelled');
  await expect(row(page, 'BL-KT-0001')).toHaveCount(0);
});

test('chi tiết chỉ xem: có câu dặn, dòng hàng, đã thu; không có nút thao tác nào ngoài Đóng; phiếu đã bỏ duyệt thì nói rõ', async ({ page }) => {
  await go(page);
  await row(page, 'BL-KT-0001').click();
  const d = dialog(page);
  await expect(d.getByTestId('ledger-detail')).toContainText('Trả hàng, sửa, huỷ làm ở phần mềm kế toán (BH10 / BH11)');
  for (const x of ['Khăn kế toán', '10.800', 'giao chiều', '97.200', '50.000', '47.200']) await expect(d).toContainText(x);
  expect(await d.getByRole('button').evaluateAll((xs) => [...new Set(xs.map((x) => (x.getAttribute('aria-label') ?? x.textContent ?? '').trim()))])).toEqual(['Đóng']);
  await page.goto('/#/don-hang/kt%3Akhong-co');
  await expect(dialog(page)).toContainText('Có thể kế toán đã bỏ duyệt');
});

test('bán tiếp cho khách của phiếu kế toán chỉ khi khách có trong danh mục', async ({ page }) => {
  await go(page);
  await expect(row(page, 'BL-KT-0002').getByRole('button')).toHaveCount(0);
  await row(page, 'BL-KT-0001').getByRole('button', { name: /Bán tiếp/ }).click();
  await expect(page.getByRole('textbox', { name: 'Tên KH' })).toHaveValue(KHACH.name);
  await expect(page).toHaveURL(/#\/ban-hang/);
});

test('không hỏi được phiếu kế toán: đơn của quầy vẫn đủ, có câu báo nhỏ', async ({ page }) => {
  await page.route(/\/api\/v1\/kiot\/phieu-ban-ke-toan\?/, (r) => r.abort());
  await open(page, 'PHKT');
  await page.getByRole('link', { name: 'Đơn hàng' }).click();
  await expect(row(page, sale)).toBeVisible();
  await expect(page.getByText('Chưa đọc được phiếu kế toán mới; đơn của quầy vẫn đủ.')).toBeVisible();
});
