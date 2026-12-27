// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:29 AM Johnny Chu - Chu Hoàng Anh] L1-TON-GIO — E2E: số tồn của dòng hàng trong giỏ mở hộp Tồn cửa hàng cùng vùng, trên API + PostgreSQL thật.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { client, HANG_RIENG, open, row, scan } from './mau';

test('giỏ hàng: bấm số tồn mở hộp Tồn cửa hàng cùng vùng theo ĐVT nhỏ nhất, còn hàng đứng trước, không giá vốn; đóng thì về nút, giỏ giữ nguyên', async ({ page, request }) => {
  const h = HANG_RIENG.TONA, post = await client(request);
  const [hang] = await query<{ id: string }>('SELECT id FROM cc_items WHERE tenant_id = 9001 AND code = $1', [h.sku]);
  for (const [kho, counted] of [['KTONA', '9'], ['KTONB', '0'], ['KTONC', '1250']]) await post('/api/v1/kiot/ton-kho/kiem-ke', { kho, lines: [{ item_id: String(hang!.id), counted }] });
  await query(`INSERT INTO kiot_vung_ban (tenant_id, chi_nhanh, vung, ten) VALUES (9001, 'CNTONA', 'GIO', 'Shop A'), (9001, 'CNTONB', 'GIO', 'Shop B'), (9001, 'CNTONC', 'GIO', 'Shop C')`);
  await open(page, 'TONA');
  await scan(page, h.sku);
  const dong = row(page, h.name), nut = dong.getByRole('button', { name: `Xem tồn ${h.sku} ở cửa hàng cùng vùng` }), hop = page.getByRole('dialog', { name: 'Tồn cửa hàng cùng vùng' });
  await dong.getByLabel(/^Đơn vị tính/).selectOption(h.loc.unit); // dòng bán theo Lốc, hộp vẫn đọc theo Hộp
  await expect(nut).toHaveText('2');
  const cho = page.waitForResponse((r) => r.url().includes('/kiot/ton-kho/cung-vung'));
  await nut.click();
  const tra = JSON.stringify(await (await cho).json());
  await expect(hop).toContainText(`${h.sku} · ${h.name} · vùng GIO`);
  await expect(hop.getByRole('columnheader')).toHaveText(['Cửa hàng', 'Tồn (Hộp)']);
  await expect(hop.locator('tbody tr')).toHaveText(['CNTONC Shop C1.250', 'CNTONB Shop B0']);
  expect(tra).not.toMatch(/gia|cost|price|von/i);
  await page.keyboard.press('Escape');
  await expect(hop).toBeHidden();
  await expect(nut).toBeFocused();
  await expect(dong).toHaveCount(1);
  await expect(dong.getByLabel(/^Đơn vị tính/)).toHaveValue(h.loc.unit);
});
