// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 05:42 PM Johnny Chu - Chu Hoàng Anh] L1-HANG-LO — E2E quét mã vạch dán theo lô (hạn, tồn của lô hiện ngay) và mặt hàng quy định không được bán, trên API + PostgreSQL thật.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { HANG, HANG_RIENG, client, confirm, dialog, itemId, open, receipt, row, scan, search } from './mau';

const { QUETLO: H, KHONGBAN: K } = HANG_RIENG;
const ngay = (n: number) => new Date(Date.now() + (n * 24 + 7) * 3_600_000).toISOString().slice(0, 10), hien = (n: number) => ngay(n).split('-').reverse().join('/');
const cam = async (on: boolean) => query('UPDATE kiot_hang_ban SET khong_ban = $2 WHERE item_id = $1', [await itemId(K.sku), on]);

test('quét mã lô: món vào giỏ, hiện số lô, hạn dùng và tồn của lô; lô quá hạn thì cảnh báo; quét mã thường thì hết câu về lô', async ({ page, request }) => {
  const post = await client(request), id = await itemId(H.sku), lo = page.getByTestId('scanned-lot');
  await post('/api/v1/kiot/ton-kho/kiem-ke', { kho: 'KE2E', lines: [{ item_id: id, counted: '20', lots: [{ lot_no: 'BG1', exp_date: ngay(30), qty: '12' }, { lot_no: 'BG0', exp_date: ngay(-2), qty: '3' }] }] });
  for (const [ma, so, han] of [['LOBG1', 'BG1', 30], ['LOBG0', 'BG0', -2]] as const) await query('INSERT INTO kiot_ma_vach_lo (tenant_id, ma, item_id, so_lo, han) SELECT tenant_id, $2, id, $3, $4 FROM cc_items WHERE id = $1', [id, ma, so, ngay(han)]);
  await open(page, 'QUETLO');
  await scan(page, 'LOBG1');
  await expect(lo).toHaveText(`${H.name}: Lô BG1 · HSD ${hien(30)} (còn 30 ngày) · tồn lô 12`);
  await expect(lo).toHaveAttribute('role', 'status');
  await expect(row(page, H.name).getByLabel(/Số lượng/)).toHaveValue('1');
  await scan(page, 'LOBG0');
  await expect(lo).toHaveText(`${H.name}: Lô BG0 · HSD ${hien(-2)} (đã quá hạn 2 ngày) · tồn lô 3`);
  await expect(lo).toHaveAttribute('role', 'alert');
  await expect(row(page, H.name).getByLabel(/Số lượng/)).toHaveValue('2'); // cùng mặt hàng thì cộng dồn
  await search(page).fill('LOBG1'); // gõ tay thì bảng gợi ý cũng nêu lô
  await expect(page.getByRole('option').filter({ hasText: H.name })).toContainText('Lô BG1');
  await page.keyboard.press('Escape');
  await scan(page, HANG.khan.barcode);
  await expect(row(page, HANG.khan.name)).toBeVisible();
  await expect(lo).toHaveCount(0);
});

test('mặt hàng không được bán: tìm vẫn thấy kèm ghi chú, không thêm được vào giỏ; bị cấm lúc đang ở giỏ thì tô dòng đó và không bán', async ({ page }) => {
  await open(page, 'QUETLO');
  await cam(true);
  try {
    await search(page).fill(K.sku);
    await expect(page.getByRole('option').filter({ hasText: K.name })).toContainText('Không được bán');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert').filter({ hasText: K.name })).toHaveText(`${K.name} được quy định không được bán, chỉ dùng xuất điều chỉnh.`);
    await expect(row(page, K.name)).toHaveCount(0);
    await cam(false);
    await scan(page, K.barcode);
    await expect(row(page, K.name)).toBeVisible();
    await expect(page.getByTestId('total')).toHaveText('500.000');
    await page.keyboard.press('F7');
    await expect(confirm(page)).toBeEnabled();
    await cam(true);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert').filter({ hasText: `${K.name} được quy định không được bán` })).toContainText('Bỏ dòng này');
    await expect(receipt(page)).toHaveCount(0);
    await expect(dialog(page)).toHaveCount(0);
    await expect(row(page, K.name)).toBeVisible();
  } finally { await cam(false); }
});
