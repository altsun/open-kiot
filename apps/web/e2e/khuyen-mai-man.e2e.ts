// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:30 AM Johnny Chu - Chu Hoàng Anh] L2-KM-MAN — E2E mục Khuyến mại ở Thiết lập: khai ở màn thì quầy áp được, mất trả lời không thành hai chương trình, người khác sửa trước, mua tặng theo ĐVT, lưu trữ. API + PostgreSQL thật.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { client, dialog, HANG, itemId, open, scan } from './mau';

const CHU = 'chu-km@vi-du.test';
interface Row { id: string; code: string; kind: string; active: boolean; auto_apply: boolean; version: number; options: object; rules: object[]; archived: boolean }
const rows = async (code: string) => (await query('SELECT id, code, kind, active, auto_apply, version, options, rules, archived_at IS NOT NULL AS archived FROM kiot_khuyen_mai WHERE code = $1 ORDER BY id', [code])) as unknown as Row[];
test.beforeAll(async () => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
});
test.afterAll(async () => { await query("UPDATE kiot_khuyen_mai SET active = false, archived_at = coalesce(archived_at, now()) WHERE code LIKE 'E2EKM%'"); }); // quầy của tệp khác không dính chương trình này

const chon = async (p: Page, danhSach: string, sku: string) => {
  const o = dialog(p).getByLabel(`${danhSach}: gõ mã hoặc tên hàng`);
  await o.fill(sku); await o.press('Enter');
  await dialog(p).getByRole('button', { name: new RegExp(`^\\+ ${sku} `) }).click();
};
const luu = (p: Page) => dialog(p).getByRole('button', { name: 'Lưu', exact: true }).click();
const vao = async (p: Page) => { await open(p, 'KMMAN', CHU); await p.goto('/#/thiet-lap/khuyen-mai'); await expect(p.getByRole('button', { name: 'Lập khuyến mại' })).toBeVisible(); };

test('khai giảm 25% ở màn thì quầy tính ngay; mất trả lời rồi bấm lại vẫn một chương trình; tắt thì quầy bán giá thường', async ({ page, request }) => {
  await vao(page);
  await page.getByRole('button', { name: 'Lập khuyến mại' }).click();
  const hop = dialog(page);
  await hop.getByLabel('Mã khuyến mại').fill('E2EKM1');
  await hop.getByLabel('Tên khuyến mại').fill('Mũ len giảm 25%');
  await luu(page);
  await expect(hop.getByRole('alert')).toHaveText('Dòng 1: chọn mặt hàng.');
  await chon(page, 'Mặt hàng', HANG.mu.sku);
  await hop.getByLabel('Phần trăm giảm').fill('25');
  await page.route('**/api/v1/kiot/khuyen-mai', async (r) => { if (r.request().method() !== 'POST') return r.fallback(); await r.fetch(); await r.abort('connectionreset'); await page.unroute('**/api/v1/kiot/khuyen-mai'); });
  await luu(page);
  await expect(hop.getByRole('alert')).toBeVisible();
  await luu(page);
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu chương trình E2EKM1.' })).toBeVisible();
  const [a, ...du] = await rows('E2EKM1');
  expect([du, a!.kind, a!.active, a!.options, a!.rules]).toEqual([[], 'percent', true, {}, [{ type: 'percent', item_id: await itemId(HANG.mu.sku), pct: '25' }]]);

  await page.getByRole('link', { name: 'Bán hàng', exact: true }).click();
  await scan(page, HANG.mu.barcode);
  await expect(page.getByTestId('total')).toHaveText('30.000');

  await page.goto('/#/thiet-lap/khuyen-mai');
  await page.getByRole('button', { name: 'Sửa khuyến mại E2EKM1' }).click();
  await hop.getByLabel('Tên khuyến mại').fill('Tên khác');
  const post = await client(request, CHU);
  await post('/api/v1/kiot/khuyen-mai', { id: a!.id, version: a!.version, code: 'E2EKM1', name: 'Mũ len giảm giá', kind: 'percent', active: true, rules: a!.rules });
  await luu(page);
  await expect(hop.getByRole('alert')).toContainText('vừa được người khác sửa');
  await hop.getByRole('button', { name: 'Đóng hộp' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'E2EKM1' })).toContainText('Mũ len giảm giá');
  await page.getByRole('button', { name: 'Tắt chương trình E2EKM1' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã tắt chương trình E2EKM1.' })).toBeVisible();
  expect((await rows('E2EKM1'))[0]).toMatchObject({ active: false, version: a!.version + 2 });
});

test('mua tặng theo đơn vị tính, kèm khung giờ và hạn mức; sửa lại thấy đúng như đã khai; lưu trữ thì mất khỏi danh sách đang dùng', async ({ page }) => {
  await vao(page);
  await page.getByRole('button', { name: 'Lập khuyến mại' }).click();
  const hop = dialog(page);
  await hop.getByLabel('Loại khuyến mại').selectOption('buy_get');
  await hop.getByLabel('Mã khuyến mại').fill('E2EKM2');
  await hop.getByLabel('Tên khuyến mại').fill('Mua lốc sữa tặng khăn');
  await chon(page, 'Hàng phải mua', HANG.loc.sku);
  await hop.getByLabel(`Hàng phải mua, đơn vị: ${HANG.loc.name}`).selectOption(HANG.loc.loc.unit);
  await hop.getByLabel(`Hàng phải mua, số lượng: ${HANG.loc.name}`).fill('2');
  await chon(page, 'Quà tặng', HANG.khan.sku);
  await hop.getByText('Điều kiện áp').click();
  await hop.getByLabel('Chủ nhật').check();
  await hop.getByLabel('Từ giờ').fill('08:00');
  await luu(page);
  await expect(hop.getByRole('alert')).toHaveText('Khung giờ phải có đủ giờ đầu và giờ cuối.');
  await hop.getByLabel('Đến giờ').fill('11:30');
  await hop.getByText('Hạn mức và kho quà chung').click();
  await hop.getByLabel('Quà: mỗi cửa hàng').fill('10');
  await luu(page);
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu chương trình E2EKM2.' })).toBeVisible();
  expect((await rows('E2EKM2'))[0]).toMatchObject({ kind: 'buy_get', options: { weekdays: [7], time_start: '08:00', time_end: '11:30', limits: { gift: { per_shop: '10' } } },
    rules: [{ type: 'buy_get', buy: [{ item_id: await itemId(HANG.loc.sku), unit: HANG.loc.loc.unit, qty: '2' }], gifts: [{ item_id: await itemId(HANG.khan.sku), qty: 1 }] }] });
  await page.getByRole('button', { name: 'Sửa khuyến mại E2EKM2' }).click();
  await expect(hop.getByLabel(`Hàng phải mua, đơn vị: ${HANG.loc.name}`)).toHaveValue(HANG.loc.loc.unit);
  await expect(hop.getByLabel(`Hàng phải mua, số lượng: ${HANG.loc.name}`)).toHaveValue('2');
  await hop.getByRole('button', { name: 'Đóng hộp' }).click();
  await page.getByRole('button', { name: 'Lưu trữ E2EKM2', exact: true }).click();
  await page.getByRole('button', { name: 'Lưu trữ E2EKM2, không dùng lại' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu trữ E2EKM2.' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'E2EKM2' })).toHaveCount(0);
  expect((await rows('E2EKM2'))[0]).toMatchObject({ archived: true, active: false });
});
