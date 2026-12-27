// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:07 PM Johnny Chu - Chu Hoàng Anh] L4-TON-VUNG — E2E hộp Tồn cửa hàng cùng vùng mở từ báo cáo tồn, trên API + PostgreSQL thật.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { btn, kho, line } from './kho-mau';
import { client } from './mau';

test('bấm số tồn mở hộp cửa hàng cùng vùng: chưa khai vùng thì nói rõ; có vùng thì còn hàng đứng trước, không giá; lỗi mạng thử lại được; đóng thì con trỏ về nút', async ({ page, request }) => {
  const post = await client(request), d = await post('/api/v1/catalog/item', { code: 'VUNG1', name: 'Sữa vùng', uom: 'Hộp' }), item_id = String(d.item_id ?? d.id);
  await post('/api/v1/kiot/hang-ban', { item_id, tax_code: 'R08' });
  for (const [k, counted] of [['KS', '4'], ['KT', '1250'], ['KH', '7']]) await post('/api/v1/kiot/ton-kho/kiem-ke', { kho: k, lines: [{ item_id, counted }] });
  await kho(page, undefined, 'KEA', 'CNS');
  const nut = btn(page, 'Xem tồn VUNG1 ở cửa hàng cùng vùng'), hop = page.getByRole('dialog', { name: 'Tồn cửa hàng cùng vùng' });
  await expect(nut).toHaveText('4');
  await nut.click();
  await expect(hop).toContainText('Cửa hàng này chưa thuộc vùng nào, hoặc vùng không có cửa hàng khác.');
  await page.keyboard.press('Escape');
  await expect(hop).toBeHidden();
  await expect(nut).toBeFocused();
  await query(`INSERT INTO kiot_vung_ban (tenant_id, chi_nhanh, vung, ten) VALUES (9001, 'CNS', 'E2E', 'Shop S'), (9001, 'CNH', 'E2E', 'Shop H'), (9001, 'CNT', 'E2E', 'Shop T')`);
  await page.route('**/kiot/ton-kho/cung-vung*', (r) => r.abort(), { times: 1 });
  await nut.click();
  await expect(hop).toContainText('Không tải được tồn cửa hàng khác');
  await hop.getByRole('button', { name: 'Thử lại' }).click();
  await expect(hop).toContainText('VUNG1 · Sữa vùng · vùng E2E');
  await expect(hop.locator('tbody tr')).toHaveText(['CNT Shop T1.250', 'CNH Shop H7']);
  await expect(hop.getByRole('columnheader')).toHaveText(['Cửa hàng', 'Tồn (Hộp)']);
  await hop.getByRole('button', { name: 'Đóng', exact: true }).last().click();
  await expect(nut).toBeFocused();
  await expect(line(page, 'VUNG1')).toHaveCount(1);
});
