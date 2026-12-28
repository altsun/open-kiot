// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 02:00 PM Johnny Chu - Chu Hoàng Anh] L1-KM — E2E khuyến mại ở màn bán trên API + PostgreSQL thật: tự chọn, bỏ chọn, bảng khuyến mại trước khi trả tiền, quà, mã giảm giá, chương trình đổi giữa chừng.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { query, salesOf } from './csdl';
import { HANG, HANG_RIENG, KHACH, client, confirm, dialog, itemId, open, receipt, row, scan } from './mau';

const total = (p: Page) => p.getByTestId('total');
const table = (p: Page) => p.getByTestId('promo-table');
const picks = (p: Page) => table(p).locator('tbody tr');
const go = (p: Page) => dialog(p).getByRole('button', { name: 'Tiến hành thanh toán' });
const usesOf = (quay: string) => query(`SELECT k.program_code AS code, k.via_coupon AS coupon, k.discount::int AS discount, l.is_gift AS gift, l.unit_qty::float AS qty FROM kiot_sale_khuyen_mai k JOIN kiot_sale s ON s.id = k.sale_id
  JOIN kiot_quay q ON q.id = s.quay_id JOIN kiot_sale_line l ON l.sale_id = s.id AND l.line_key = k.line_key WHERE q.code = $1 ORDER BY k.id`, [quay]);
type Post = Awaited<ReturnType<typeof client>>;
let made: { post: Post; id: string }[] = [];
async function programs(request: APIRequestContext) {
  const post = await client(request);
  return async (code: string, kind: string, name: string, rules: object[], more: object = {}) => {
    const p = await post('/api/v1/kiot/khuyen-mai', { code, name, kind, rules, active: true, allow_stack: false, ...more });
    if (!('id' in more)) made.push({ post, id: p.id! });
    return p;
  };
}
test.afterEach(async () => { for (const m of made) await m.post(`/api/v1/kiot/khuyen-mai/${m.id}/luu-tru`, {}); made = []; });

test('giảm giá: máy tự chọn chương trình mới nhất, bấm thanh toán thì xem bảng trước; lọc không dấu, dòng trùng báo lý do, bỏ rồi chọn lại, Enter đi tiếp', async ({ page, request }) => {
  const save = await programs(request), ao = await itemId(HANG_RIENG.KMGIAM.sku);
  await save('AO10', 'percent', 'Đầm giảm 10%', [{ type: 'percent', item_id: ao, pct: '10' }]);
  await save('AO20', 'percent', 'Đầm giảm 20%', [{ type: 'percent', item_id: ao, pct: '20' }]);
  await open(page, 'KMGIAM');
  await scan(page, HANG_RIENG.KMGIAM.barcode);
  await expect(total(page)).toHaveText('80.000');
  await expect(row(page, HANG_RIENG.KMGIAM.name)).toContainText('KM −20.000');
  await expect(page.getByRole('button', { name: 'Khuyến mãi (1)' })).toBeVisible();
  await page.keyboard.press('F7');
  await expect(table(page)).toContainText('Kiểm tra khuyến mãi trước khi thanh toán');
  await expect(picks(page)).toHaveCount(2);
  await picks(page).filter({ hasText: 'Đầm giảm 10%' }).click();
  await expect(table(page).locator('.ks-note')).toHaveText('Không chọn được dòng này: Trùng sản phẩm với chương trình đã chọn');
  await picks(page).filter({ hasText: 'Đầm giảm 20%' }).click();
  await expect(table(page).locator('.ks-note')).toContainText('Đã bỏ khuyến mãi: Đầm giảm 20%, Đầm xoè');
  await expect(total(page)).toHaveText('100.000');
  await table(page).getByRole('button', { name: 'Chọn lại' }).click();
  await expect(total(page)).toHaveText('80.000');
  const filter = page.getByLabel('Lọc khuyến mãi');
  await filter.fill('dam xoe');
  await expect(picks(page)).toHaveCount(2);
  await filter.fill('zzz');
  await expect(table(page)).toContainText('Không có dòng nào khớp "zzz".');
  await filter.fill('damxoe');
  await expect(go(page)).toBeEnabled();
  await filter.press('Enter');
  await expect(dialog(page).locator('.ks-due b')).toHaveText('80.000');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('receipt-total')).toHaveText('80.000');
  await page.keyboard.press('Enter');
  expect(await salesOf('KMGIAM')).toMatchObject([{ total: '80000.00' }]);
  expect(await usesOf('KMGIAM')).toEqual([{ code: 'AO20', coupon: false, discount: 20000, gift: false, qty: 1 }]);

  // khung nhanh không chặn màn: bỏ chọn thì máy không tự chọn lại, giỏ đổi thì tính lại từ đầu
  await scan(page, HANG_RIENG.KMGIAM.barcode);
  await page.getByRole('button', { name: 'Khuyến mãi (1)' }).click();
  await page.getByRole('checkbox', { name: 'Đầm giảm 20%, Đầm xoè' }).click();
  await expect(total(page)).toHaveText('100.000');
  await page.getByRole('checkbox', { name: 'Đầm giảm 10%, Đầm xoè' }).click();
  await expect(total(page)).toHaveText('90.000');
  await expect(page.getByRole('checkbox', { name: 'Đầm giảm 20%, Đầm xoè' })).toBeDisabled();
  await row(page, HANG_RIENG.KMGIAM.name).getByRole('button', { name: /^Tăng/ }).click();
  await expect(total(page)).toHaveText('180.000');
});

test('quà: máy không tự chọn; mỗi nhóm phải chọn một quà mới đi tiếp; hạ số quà; quà trừ tồn, dòng quà 0đ', async ({ page, request }) => {
  const save = await programs(request);
  const [mua1, mua2, qua1, qua2] = await Promise.all([HANG_RIENG.KMQUA_1, HANG_RIENG.KMQUA_2, HANG_RIENG.KMQUA_3, HANG_RIENG.KMQUA_4].map((x) => itemId(x.sku)));
  await save('TANG', 'buy_get', 'Mua đồ bé tặng quà', [{ type: 'buy_get', buy: [{ item_id: mua1, qty: '1' }, { item_id: mua2, qty: '1' }], gifts: [{ item_id: qua1, qty: 1 }, { item_id: qua2, qty: 2 }] }]);
  await open(page, 'KMQUA');
  await scan(page, HANG_RIENG.KMQUA_1.barcode, HANG_RIENG.KMQUA_1.barcode, HANG_RIENG.KMQUA_1.barcode, HANG_RIENG.KMQUA_1.barcode, HANG_RIENG.KMQUA_2.barcode);
  await expect(total(page)).toHaveText('440.000');
  await expect(page.getByTestId('promo-gift')).toHaveCount(0);
  await page.keyboard.press('F7');
  await expect(picks(page)).toHaveCount(4);
  await expect(go(page)).toBeEnabled(); // khách không lấy quà cũng bán được
  const four = picks(page).filter({ hasText: 'TẶNG 4' }), eight = picks(page).filter({ hasText: 'TẶNG 8' });
  await eight.click();
  await expect(eight.getByRole('checkbox')).toBeChecked();
  await expect(table(page).getByRole('alert')).toContainText('Cần chọn đủ quà');
  await expect(go(page)).toBeDisabled();
  await four.click();
  await expect(four.getByRole('checkbox')).toBeChecked();
  await expect(eight.getByRole('checkbox')).not.toBeChecked();
  await picks(page).filter({ hasText: 'TẶNG 2' }).click();
  await expect(table(page).getByRole('alert')).toHaveCount(0);
  await dialog(page).getByRole('button', { name: 'Mã giảm giá' }).click(); // sang khung nhanh có ô nhập mã
  await expect(page.getByLabel('Mã giảm giá', { exact: true })).toBeVisible();
  const gifts = page.getByTestId('promo-gift');
  await expect(gifts).toHaveCount(2);
  await expect(gifts.filter({ hasText: HANG_RIENG.KMQUA_3.name })).toContainText('Tồn quà chỉ đủ 3/4');
  const less = page.getByLabel(`Số lượng quà ${HANG_RIENG.KMQUA_3.name}`);
  const lyDo = page.getByRole('dialog', { name: `Hạ quà: ${HANG_RIENG.KMQUA_3.name}` });
  await less.fill('2');
  await less.press('Enter');
  await expect(lyDo).toContainText('Tặng 2/4 (chương trình cho 4)');
  await expect(lyDo.getByRole('button', { name: 'Hạ quà' })).toBeDisabled();
  await lyDo.getByRole('button', { name: 'Huỷ (Esc)' }).click(); // không có lý do thì số quà giữ nguyên
  await expect(less).toHaveValue('3');
  await less.fill('2');
  await less.press('Enter');
  await lyDo.getByRole('textbox').fill('Một chiếc bị rách hộp');
  await lyDo.getByRole('button', { name: 'Hạ quà' }).click();
  await expect(gifts.filter({ hasText: HANG_RIENG.KMQUA_3.name })).toContainText('Đã hạ 2/4 — Một chiếc bị rách hộp');
  await expect(less).toHaveValue('2');
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled(); // đã xem bảng, không hỏi lại
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('receipt-total')).toHaveText('440.000');
  expect((await usesOf('KMQUA')).map((u) => [u.code, u.gift, u.qty]).sort()).toEqual([['TANG', true, 2], ['TANG', true, 2]]);
  expect(await query(`SELECT qty_base::float AS q FROM kiot_stock_balance WHERE item_id = $1 AND kho = 'KE2E'`, [qua1])).toEqual([{ q: 1 }]);
});

test('mã giảm giá: gõ chữ thường vẫn nhận, mã sai báo riêng và không chặn bán, bỏ mã thì hết giảm; mỗi khách một lượt', async ({ page, request }) => {
  const save = await programs(request);
  await save('GIAM15', 'voucher', 'Giảm 15.000', [{ type: 'voucher', mode: 'amount', value: '15000' }]);
  await open(page, 'KMMA');
  await scan(page, HANG.khan.barcode);
  await page.getByRole('button', { name: 'Khuyến mãi (0)' }).click();
  const code = async (x: string) => { await page.getByLabel('Mã giảm giá', { exact: true }).fill(x); await page.keyboard.press('Enter'); };
  const coupon = (x: string) => page.getByTestId('coupon').filter({ hasText: x });
  const pick = async () => { await page.getByRole('combobox', { name: 'Khách hàng' }).fill(KHACH.phone); await page.getByRole('option', { name: KHACH.name }).click(); };
  await pick();
  await code('giam15');
  await expect(coupon('GIAM15')).toContainText('Giảm 15.000');
  await expect(total(page)).toHaveText('20.000');
  await page.getByRole('button', { name: 'Bỏ mã GIAM15' }).click();
  await expect(total(page)).toHaveText('35.000');
  await code('GIAM15');
  await code('KHONGCO');
  await expect(coupon('KHONGCO')).toHaveAttribute('data-bad', 'true');
  await expect(total(page)).toHaveText('20.000');
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('receipt-total')).toHaveText('20.000');
  await page.keyboard.press('Enter');
  expect(await usesOf('KMMA')).toMatchObject([{ code: 'GIAM15', coupon: true, discount: 15000 }]);
  await scan(page, HANG.khan.barcode);
  await pick();
  await code('GIAM15');
  await expect(coupon('GIAM15')).toHaveAttribute('data-bad', 'true');
  await expect(total(page)).toHaveText('35.000');
});

test('chương trình đổi sau khi báo giá: đơn bị từ chối, không bán theo số cũ, tính lại rồi bán được', async ({ page, request }) => {
  const save = await programs(request), phao = await itemId(HANG_RIENG.KMDOI.sku);
  const rule = (pct: string) => [{ type: 'percent', item_id: phao, pct }];
  const p = await save('DOIKM', 'percent', 'Phao giảm', rule('10'));
  await open(page, 'KMDOI');
  await scan(page, HANG_RIENG.KMDOI.barcode);
  await page.keyboard.press('F7');
  await go(page).click();
  await expect(confirm(page)).toBeEnabled();
  await save('DOIKM', 'percent', 'Phao giảm', rule('30'), { id: p.id, version: 1 });
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'Khuyến mãi vừa thay đổi' })).toBeVisible();
  await expect(total(page)).toHaveText('70.000');
  expect(await salesOf('KMDOI')).toEqual([]);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  expect(await salesOf('KMDOI')).toMatchObject([{ total: '70000.00' }]);
});

// [2026-12-27 03:12 PM Johnny Chu - Chu Hoàng Anh] L1-QUY — phím Enter còn đang giữ từ ô quét không được bấm luôn "Tiến hành thanh toán" (PromotionDialog.tsx:139 của OpenPOS)
test('Enter trong nửa giây đầu của bảng khuyến mại bị bỏ qua; đủ nửa giây thì Enter là Tiến hành thanh toán', async ({ page, request }) => {
  const save = await programs(request);
  await save('ENTER10', 'percent', 'Đèn giảm 10%', [{ type: 'percent', item_id: await itemId(HANG_RIENG.KMENTER.sku), pct: '10' }]);
  await page.clock.install();
  await open(page, 'KMENTER');
  await scan(page, HANG_RIENG.KMENTER.barcode);
  await expect(total(page)).toHaveText('90.000');
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 1_000));
  await page.keyboard.press('F7');
  await expect(go(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await page.clock.runFor(499);
  await page.keyboard.press('Enter');
  await expect(table(page)).toBeVisible();
  await expect(confirm(page)).toHaveCount(0);
  await page.clock.runFor(1);
  await page.keyboard.press('Enter');
  await expect(table(page)).toHaveCount(0);
  await expect(confirm(page)).toBeVisible();
  await expect(dialog(page).locator('.ks-due b')).toHaveText('90.000');
});
