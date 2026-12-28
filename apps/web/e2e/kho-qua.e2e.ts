// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:20 PM Johnny Chu - Chu Hoàng Anh] L2-KHO-QUA-BAN — E2E kho quà ở màn bán trên API + PostgreSQL thật: hộp quà tay hiện tồn kho quà; quà chương trình hết ở kho quà thì chuyển từ kho bán ngay trong bảng khuyến mãi rồi bán tiếp.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { client, dialog, HANG_RIENG, itemId, open, scan } from './mau';

const NON = HANG_RIENG.KHOQUA_1, BONG = HANG_RIENG.KHOQUA_2, T = 9001;
const ton = async (kho: string, item: string) => Number((await query('SELECT qty_base::float8 AS q FROM kiot_stock_balance WHERE tenant_id = $1 AND kho = $2 AND item_id = $3', [T, kho, item]))[0]?.q ?? 0);
const phieu = async () => Number((await query("SELECT count(*)::int AS n FROM kiot_chuyen_kho WHERE tenant_id = 9001 AND to_kho = 'KKME'"))[0]!.n);
const bang = (p: Page) => p.getByTestId('promo-table'), hop = (p: Page) => p.getByRole('dialog', { name: 'Chuyển sang kho quà' });
let non = '', bong = '', km = '';
test.beforeAll(async ({ request }) => {
  await query("UPDATE kiot_quay SET chi_nhanh = 'CNKQ', kho = 'KBKQ' WHERE tenant_id = 9001 AND code = 'KHOQUA'");
  const post = await client(request);
  non = await itemId(NON.sku); bong = await itemId(BONG.sku);
  await post('/api/v1/kiot/ton-kho/kiem-ke', { kho: 'KBKQ', lines: [{ item_id: non, counted: '20' }, { item_id: bong, counted: '4' }] });
  km = (await post('/api/v1/kiot/khuyen-mai', { code: 'KQTANG', name: 'Mua nón tặng bóng', kind: 'buy_get', active: true, allow_stack: true, rules: [{ type: 'buy_get', buy: [{ item_id: non, qty: '1' }], gifts: [{ item_id: bong, qty: 1 }] }] })).id!;
});
test.afterAll(async ({ request }) => { await (await client(request))(`/api/v1/kiot/khuyen-mai/${km}/luu-tru`, {}); });
const khai = (on: boolean) => query("INSERT INTO kiot_kho_qua (tenant_id, chi_nhanh, kho, dang_dung) VALUES (9001, 'CNKQ', 'KKME', $1) ON CONFLICT (tenant_id, chi_nhanh) DO UPDATE SET dang_dung = excluded.dang_dung", [on]);

test('chi nhánh không có kho quà riêng: hộp quà tay hiện tồn kho bán, quà hết tồn thì không có nút chuyển', async ({ page }) => {
  await khai(false);
  await open(page, 'KHOQUA', 'quan-ly@vi-du.test');
  await scan(page, ...Array<string>(5).fill(NON.barcode)); // tặng 5 bóng mà kho bán có 4
  await page.getByRole('button', { name: 'Thêm quà ngoài CTKM' }).click();
  await dialog(page).getByLabel('Hàng tặng').fill(BONG.sku);
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toContainText('SL tồn 4');
  await expect(page.getByTestId('gift-stock')).toHaveCount(0);
  await dialog(page).getByRole('button', { name: 'Huỷ' }).click();
  await page.keyboard.press('F7');
  await expect(bang(page)).toContainText(BONG.name);
  await expect(bang(page).getByRole('button', { name: 'Chuyển sang kho quà' })).toHaveCount(0);
});

test('quà hết ở kho quà: chuyển từ kho bán ngay trong bảng khuyến mãi; quá tồn kho bán thì chặn; mất trả lời bấm lại không chuyển hai lần', async ({ page }) => {
  await khai(true);
  await open(page, 'KHOQUA', 'quan-ly@vi-du.test');
  await scan(page, NON.barcode, NON.barcode);
  await page.getByRole('button', { name: 'Thêm quà ngoài CTKM' }).click();
  await dialog(page).getByLabel('Hàng tặng').fill(BONG.sku);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('gift-stock')).toHaveText('Tồn kho quà 0');
  await dialog(page).getByRole('button', { name: 'Huỷ' }).click();
  await page.keyboard.press('F7');
  const dong = bang(page).locator('tbody tr').filter({ hasText: BONG.name });
  await expect(dong).toContainText('HẾT TỒN');
  await dong.getByRole('button', { name: 'Chuyển sang kho quà' }).click();
  const so = hop(page).getByLabel(/^Số lượng/), chuyen = hop(page).getByRole('button', { name: 'Chuyển sang kho quà' });
  await expect(so).toHaveValue('2'); // đúng số còn thiếu
  await expect(hop(page)).toContainText('Từ kho bán KBKQ, tồn 4');
  await expect(hop(page)).toContainText('Sang kho quà KKME, tồn 0');
  await expect(hop(page).getByLabel('Ghi chú')).toHaveValue('Chuyển hàng sang kho quà từ máy bán');
  for (const [v, loi] of [['0', 'Số lượng phải lớn hơn 0.'], ['5', 'Kho bán chỉ còn 4, không chuyển quá số tồn.'], ['', 'Số lượng phải lớn hơn 0.']] as const) {
    await so.fill(v);
    await expect(hop(page).getByRole('alert')).toContainText(loi);
    await expect(chuyen).toBeDisabled();
  }
  await so.fill('3');
  let mat = true;
  await page.route('**/api/v1/kiot/chuyen-kho/kho-qua', async (r) => { if (!mat) return r.continue(); mat = false; await r.fetch(); await r.abort('connectionreset'); });
  await so.press('Enter');
  await expect(hop(page).getByRole('alert')).toBeVisible();
  await expect(hop(page)).toBeVisible();
  await chuyen.click();
  await expect(hop(page)).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Đã chuyển 3 Quả BONGTAY sang kho quà, phiếu' })).toBeVisible();
  expect([await ton('KBKQ', bong), await ton('KKME', bong), await phieu()]).toEqual([1, 3, 1]);
  await expect(dong).not.toContainText('HẾT TỒN'); // đã hỏi lại khuyến mãi
  await expect(dong.getByRole('button', { name: 'Chuyển sang kho quà' })).toHaveCount(0);
  if (!(await dong.getByRole('checkbox').isChecked())) await dong.getByRole('checkbox').click();
  await expect(dong.getByRole('checkbox')).toBeChecked();
  await dialog(page).getByRole('button', { name: 'Tiến hành thanh toán' }).click();
  await expect(dialog(page).getByRole('button', { name: /^Xác nhận|^Thanh toán|^Thu tiền/ }).first()).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect.poll(() => ton('KKME', bong)).toBe(1); // bán xong: 2 quà trừ kho quà
  expect(await ton('KBKQ', bong)).toBe(1);
});
