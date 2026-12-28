// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 04:00 AM Johnny Chu - Chu Hoàng Anh] L2-NGUON-MAN — E2E mục Nguồn bán ở Thiết lập và báo cáo dùng voucher: khai ở màn thì quầy chọn được, mất trả lời không báo trùng mã, ngừng thì quầy hết thấy. API + PostgreSQL thật.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { client, confirm, dialog, HANG, open, scan } from './mau';

const CHU = 'chu-nguon@vi-du.test', KHACH = { phone: '0944000019', name: 'Chị Chín Báo Cáo' };
test.beforeAll(async () => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
});
test.afterAll(async () => { await query("DELETE FROM kiot_nguon_ban WHERE code = 'E2E_CHO'"); });
const ban = async (p: Page) => { await p.keyboard.press('F7'); await expect(confirm(p)).toBeEnabled(); await p.keyboard.press('Enter'); await expect(p.getByTestId('total')).toHaveText('0'); };
const nguon = (p: Page) => p.getByRole('combobox', { name: 'Nguồn bán', exact: true });

test('thêm nguồn ở màn thì quầy bán được với nguồn đó; trùng tên thì báo; đổi tên không đổi đơn cũ; ngừng thì quầy hết thấy', async ({ page }) => {
  await open(page, 'NGMAN', CHU);
  await page.goto('/#/thiet-lap/nguon-ban');
  await expect(page.getByRole('row')).toHaveCount(15); // 14 nguồn sẵn có và dòng tiêu đề
  await page.getByRole('button', { name: 'Thêm nguồn bán' }).click();
  const hop = dialog(page);
  await hop.getByLabel('Mã nguồn').fill('e2e_cho');
  await hop.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(hop.getByRole('alert')).toHaveText('Nhập tên nguồn bán.');
  await hop.getByLabel('Tên nguồn').fill('zalo');
  await hop.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(hop.getByRole('alert')).toContainText('Tên nguồn bán "zalo" đã có');
  await hop.getByLabel('Tên nguồn').fill('Chợ phiên');
  await page.route('**/api/v1/kiot/nguon-ban', async (r) => { if (r.request().method() !== 'POST') return r.fallback(); await r.fetch(); await r.abort('connectionreset'); await page.unroute('**/api/v1/kiot/nguon-ban'); });
  await hop.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(hop.getByRole('alert')).toBeVisible();
  await hop.getByRole('button', { name: 'Lưu', exact: true }).click(); // gửi lại đúng lần trước, không bị báo trùng mã
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu nguồn bán Chợ phiên.' })).toBeVisible();
  expect(await query("SELECT code, name, kind, active FROM kiot_nguon_ban WHERE code = 'E2E_CHO'")).toEqual([{ code: 'E2E_CHO', name: 'Chợ phiên', kind: 'offline', active: true }]);

  await page.getByRole('link', { name: 'Bán hàng', exact: true }).click();
  await nguon(page).selectOption({ label: 'Chợ phiên' });
  await scan(page, HANG.khan.barcode);
  await ban(page);
  const don = () => query("SELECT source_code, source_name FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'NGMAN'");
  expect(await don()).toEqual([{ source_code: 'E2E_CHO', source_name: 'Chợ phiên' }]);

  await page.goto('/#/thiet-lap/nguon-ban');
  const dong = page.getByRole('row').filter({ hasText: 'E2E_CHO' });
  await expect(dong).toContainText('đã có đơn');
  await dong.getByRole('button', { name: 'Sửa nguồn bán Chợ phiên' }).click();
  await expect(hop.getByLabel('Mã nguồn')).toBeDisabled();
  await hop.getByLabel('Tên nguồn').fill('Chợ quê');
  await hop.getByRole('button', { name: 'Lưu', exact: true }).click();
  await dong.getByRole('button', { name: 'Ngừng dùng nguồn Chợ quê' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã ngừng dùng nguồn Chợ quê.' })).toBeVisible();
  await expect(dong).toContainText('Đã ngừng');
  expect(await don()).toEqual([{ source_code: 'E2E_CHO', source_name: 'Chợ phiên' }]);
  await page.getByRole('link', { name: 'Bán hàng', exact: true }).click();
  await expect(nguon(page).locator('option').first()).toHaveText('Gần shop');
  await expect(nguon(page).locator('option', { hasText: 'Chợ' })).toHaveCount(0);
});

test('báo cáo dùng voucher của đợt: số mã, tiền giảm, doanh số theo chi nhánh; lọc ngày; ngày ngược thì báo', async ({ page, request }) => {
  const post = await client(request, CHU);
  await post('/api/v1/kiot/khach', KHACH);
  const c = await post('/api/v1/kiot/voucher/dot', { code: 'E2EBC', name: 'Đợt báo cáo', kind: 'cash', issuer: 'shop', discount_value: '5000', branches: [], valid_from: '2026-01-01', valid_days: 30 });
  await post(`/api/v1/kiot/voucher/dot/${c.id}/ma`, { id: c.id, mode: 'generate', phones: [KHACH.phone] });
  const [m] = await query('SELECT code FROM kiot_voucher_code WHERE campaign_id = $1', [c.id]);
  await open(page, 'VCBC', CHU);
  await scan(page, HANG.khan.barcode);
  await page.getByRole('combobox', { name: 'Khách hàng' }).fill(KHACH.phone);
  await page.getByRole('option', { name: KHACH.name }).click();
  await page.getByRole('button', { name: /^Khuyến mãi \(/ }).click();
  await page.getByRole('region', { name: 'Voucher của khách' }).getByLabel('Mã voucher').fill(String(m!.code));
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('voucher-chosen')).toBeVisible();
  await page.keyboard.press('Escape');
  await ban(page);
  const [s] = await query("SELECT total::int AS total, business_date::text AS ngay FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'VCBC'");
  await page.goto('/#/thiet-lap/voucher');
  await page.getByRole('button', { name: 'Báo cáo dùng voucher đợt E2EBC' }).click();
  const hop = dialog(page), bang = hop.getByRole('table', { name: 'Báo cáo' });
  await expect(bang.getByRole('row').nth(1)).toContainText(`1${'5.000'}${Number(s!.total).toLocaleString('vi-VN')}`);
  await hop.getByLabel('Bán đến ngày').fill('2026-01-02');
  await expect(hop).toContainText('Chưa có đơn nào dùng voucher của đợt này');
  await hop.getByLabel('Bán từ ngày').fill('2026-01-03');
  await expect(hop.getByRole('alert')).toHaveText('Ngày kết thúc trước ngày bắt đầu.');
  await hop.getByLabel('Bán từ ngày').fill(String(s!.ngay));
  await hop.getByLabel('Bán đến ngày').fill(String(s!.ngay));
  await expect(bang).toContainText('5.000');
});
