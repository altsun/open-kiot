// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:01 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-TAB — E2E tab ghim Đơn online trên API + PostgreSQL thật: số việc chờ, báo khách phản hồi khi đang ở màn bán, công tắc bật tắt. Bot là phần giả lập: việc phía khách ghi thẳng vào CSDL thử.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, MAT_KHAU, open, row, scan } from './mau';

const CHU = 'chu-ol-tab@vi-du.test', BOT = 9001;
/** Bật lại qua API: bảng cài đặt chỉ thêm dòng, không xoá được. */
async function batLai(request: APIRequestContext) {
  const login = await request.post('/api/v1/auth/login', { data: { email: CHU, password: MAT_KHAU, tenantCode: 'e2e', refreshTransport: 'body' } }), token = (await login.json()).data.accessToken as string;
  const r = await request.put('/api/v1/kiot/cai-dat/ban-hang', { data: { online_orders: true, reason: 'xong bài thử' }, headers: { authorization: `Bearer ${token}`, 'idempotency-key': `e2e-ol-${Date.now()}` } });
  if (!r.ok()) throw new Error(await r.text());
}
test.beforeAll(async () => {
  await query("UPDATE kiot_quay SET chi_nhanh = 'CNOT' WHERE tenant_id = 9001 AND code = 'OLTAB'");
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
});
test.afterAll(({ request }) => batLai(request));
const don = async (code: string) => String((await query(`INSERT INTO kiot_online_order (tenant_id, code, chi_nhanh, waiting, source, external_ref, customer_name, phone, address, ship_fee, lines, status, page_name, created_by)
  VALUES ($1, $2, 'CNOT', false, 'FB', $2 || '-x', 'Chị Mai', '0911000077', '12 Lê Lợi', 0, $3::jsonb, 'confirmed', '', 'bot') RETURNING id::text`, [BOT, code, JSON.stringify([{ sku: HANG.khan.sku, name: HANG.khan.name, unit: 'Gói', qty: '1', price: '35000' }])]))[0]!.id);
const nhan = (id: string) => query(`INSERT INTO kiot_online_event (tenant_id, online_id, kind, side, data, actor, actor_name) VALUES ($1, $2, 'messages', 'bot', '{"count":1}', 'bot', 'Bot')`, [BOT, id]);
const ghim = (p: Page) => p.getByRole('tablist', { name: 'Trang đang mở' }).getByRole('tab', { name: /^Đơn online/ });
const bao = (p: Page) => p.getByRole('status').filter({ hasText: 'Khách vừa phản hồi' });

test('đang bán: tab ghim hiện số việc chờ và nhấp nháy; khách phản hồi thì báo 15 giây, bấm Xem mở đúng đơn, giỏ còn nguyên', async ({ page }) => {
  await page.clock.install();
  let hoi = 0; const dem = () => hoi;
  page.on('response', (r) => { if (new URL(r.url()).pathname === '/api/v1/kiot/don-online') hoi++; });
  await open(page, 'OLTAB');
  await expect(ghim(page)).toHaveText('Đơn online');
  await scan(page, HANG.khan.barcode);
  await expect.poll(dem).toBeGreaterThan(0); // đã hỏi số lần đầu sau khi chọn quầy
  const a = await don('OLTAB1');
  await nhan(a); // đã xác nhận: chỉ thành việc chờ khi khách phản hồi
  await page.clock.runFor(31_000);
  await expect(ghim(page)).toContainText('(1)');
  await expect(page.locator('.ks-page[data-hot]').getByLabel('1 đơn online đang chờ')).toBeVisible();
  await expect(bao(page)).toContainText('Khách vừa phản hồi 1 đơn online');
  await page.clock.runFor(16_000);
  await expect(bao(page)).toHaveCount(0); // tự ẩn, số trên tab vẫn còn
  await expect(ghim(page)).toContainText('(1)');
  await nhan(await don('OLTAB2')); await don('OLTAB3');
  await page.clock.runFor(31_000);
  await expect(ghim(page)).toContainText('(2)');
  await page.getByRole('button', { name: 'Xem', exact: true }).click();
  await expect(ghim(page)).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Trạng thái')).toHaveValue('feedback');
  await expect(page.getByTestId('ol-OLTAB2')).toBeVisible();
  await expect(page.getByTestId('ol-OLTAB3')).toHaveCount(0);
  await expect(bao(page)).toHaveCount(0);
  await page.getByTestId('ol-OLTAB2').getByRole('button', { name: 'Chi tiết' }).click();
  await expect(page.getByTestId('ol-detail')).toBeVisible();
  await expect(ghim(page)).toContainText('(1)'); // mở ra xem là hết một việc
  await page.getByRole('dialog').getByText('Đóng', { exact: true }).click();
  await nhan(await don('OLTAB4'));
  await page.clock.runFor(31_000);
  await expect(bao(page)).toHaveCount(1); // đang ở màn Đơn online: chỉ màn đó báo
  await page.getByRole('tab', { name: 'Bán hàng', exact: true }).click();
  await expect(row(page, HANG.khan.name)).toHaveCount(1);
  await expect(bao(page)).toHaveCount(0); // đã báo rồi, về màn bán không báo lại
  await page.clock.runFor(31_000);
  await expect(ghim(page)).toContainText('(2)');
  await expect(bao(page)).toHaveCount(0);
});

test('cửa hàng tắt đơn online: tab và mục menu mất ngay, địa chỉ cũ về màn bán; bật lại thì có', async ({ page }) => {
  await open(page, 'OLTAB', CHU);
  const menu = page.locator('.ks-top').getByRole('link', { name: 'Đơn online', exact: true });
  const doi = async (ten: RegExp) => {
    await page.goto('/#/thiet-lap/don-online');
    await page.getByRole('radio', { name: ten }).check();
    await page.getByLabel('Lý do đổi').fill('thử công tắc');
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã lưu' })).toBeVisible();
  };
  await expect(ghim(page)).toBeVisible();
  await doi(/^Tắt/);
  await expect(ghim(page)).toHaveCount(0);
  await expect(menu).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('radio', { name: /^Tắt/ })).toBeChecked();
  await expect(ghim(page)).toHaveCount(0);
  await page.goto('/#/don-online');
  await expect(page.getByRole('tab', { name: 'Bán hàng', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(ghim(page)).toHaveCount(0);
  await doi(/^Bật/);
  await expect(menu).toBeVisible();
  await expect(page.getByRole('tablist', { name: 'Trang đang mở' }).getByRole('tab')).toHaveText([/^Bán hàng/, /^Phiếu chuyển kho/, /^Đơn online/, /^Chính sách/, /^Thiết lập/]);
});
