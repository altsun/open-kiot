// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:05 PM Johnny Chu - Chu Hoàng Anh] L1-DOI — E2E đổi hàng trên API + PostgreSQL thật: khách chỉ trả phần chênh, hàng mới chưa đủ bù thì chưa bán được, đổi ngang giá, ghi nợ phần chênh, mất trả lời không thành hai lần.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, client, confirm, dialog, itemId, open, row, scan } from './mau';

const QL = 'quan-ly@vi-du.test';
const total = (p: Page) => p.getByTestId('total');
const banner = (p: Page) => p.getByTestId('exchange-banner');
const money = (p: Page) => p.getByTestId('exchange-money');
/** Đơn đổi: tổng, phần đối trừ, nợ, phiếu hoàn đi cùng, các khoản thu. */
const swaps = (quay: string) => query(`SELECT s.total::int AS total, s.offset_total::int AS offset, s.debt_total::int AS debt, s.partner_code AS partner, r.total::int AS back, r.refund_method AS by, r.reason,
  (SELECT json_agg(json_build_array(p.method_code, p.amount::int, p.tendered::int) ORDER BY p.id) FROM kiot_sale_payment p WHERE p.sale_id = s.id) AS paid
  FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id LEFT JOIN kiot_return r ON r.id = s.exchange_return_id WHERE q.code = $1 ORDER BY s.id`, [quay]);
const returns = async (quay: string) => (await query('SELECT r.id FROM kiot_return r JOIN kiot_quay q ON q.id = r.quay_id WHERE q.code = $1', [quay])).length;
type Post = Awaited<ReturnType<typeof client>>;
const sell = async (post: Post, quay: string, more: object = {}) => post('/api/v1/kiot/ban-hang', { quay, lines: [{ line_key: 'a', item_id: await itemId(HANG.khan.sku), unit: 'Gói', qty: '2' }], payments: [{ method: 'TM', amount: '70000' }], ...more });
/** Từ màn Hoàn hàng: trả số khăn này rồi bấm Đổi hàng. */
async function swap(page: Page, saleNo: string, qty: string) {
  await page.goto(`/#/hoan-hang?don=${saleNo}`);
  await dialog(page).getByLabel(`Hoàn ${HANG.khan.name}`).fill(qty);
  await dialog(page).getByLabel('Lý do').fill('đổi loại khác');
  await dialog(page).getByRole('button', { name: 'Đổi hàng' }).click();
  await expect(banner(page)).toContainText(`Đang đổi hàng cho phiếu ${saleNo}`);
}

test('đổi sang món đắt hơn: thiếu lý do thì báo, khách chỉ trả phần chênh, chặn QR, một lần ghi cả phiếu hoàn và đơn mới', async ({ page, request }) => {
  const sale = await sell(await client(request), 'DOICAO');
  await open(page, 'DOICAO', QL);
  await page.goto(`/#/hoan-hang?don=${sale.sale_no}`);
  await dialog(page).getByRole('button', { name: 'Đổi hàng' }).click();
  await expect(dialog(page)).toContainText('Chọn hàng khách trả.');
  await dialog(page).getByLabel(`Hoàn ${HANG.khan.name}`).fill('1');
  await expect(dialog(page)).toContainText('Nhập lý do đổi.');
  await swap(page, sale.sale_no!, '1');
  await expect(page.getByRole('status').filter({ hasText: 'chọn hàng mới' })).toContainText('tiền hàng trả 35.000đ được trừ khi thanh toán');
  await expect(page.getByRole('button', { name: /^Hóa đơn 2/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(money(page)).toContainText(`Phiếu hoàn ${sale.sale_no}−35.000`);
  await expect(page.getByRole('combobox', { name: 'Khách hàng' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Thêm quà ngoài CTKM' })).toHaveCount(0);
  expect(await returns('DOICAO')).toBe(0); // chưa thanh toán thì chưa có phiếu hoàn

  await scan(page, HANG.ta.barcode);
  await expect(money(page)).toContainText('Hàng bán mới215.000');
  await expect(total(page)).toHaveText('180.000');
  await expect(page.locator('.ks-total dt')).toHaveText('Khách phải trả');
  await page.getByLabel('Hình thức TT').selectOption('QR');
  await page.getByRole('button', { name: 'Thanh toán', exact: true }).click();
  await expect(page.getByText('Đổi hàng: thanh toán phần chênh bằng tiền mặt hoặc nhiều hình thức.')).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  await page.keyboard.press('F9');
  await expect(dialog(page).getByLabel('Số tiền Thẻ', { exact: true })).toHaveValue('180.000');
  await expect(dialog(page).getByRole('checkbox', { name: /QR/ })).toHaveCount(0);
  await dialog(page).getByRole('button', { name: 'Huỷ' }).click();
  await page.keyboard.press('F7');
  await expect(dialog(page).locator('.ks-due b')).toHaveText('180.000');
  await dialog(page).getByLabel('Khách đưa').fill('200000');
  await expect(page.getByTestId('change')).toHaveText('20.000');
  await confirm(page).click();
  await expect(page.getByTestId('receipt-exchange')).toHaveText('−35.000');
  await expect(page.getByTestId('receipt')).toContainText(/Đổi hàng: phiếu hoàn TH-\d+-\d+, trừ/);
  await expect(page.getByTestId('receipt-change')).toHaveText('20.000');
  expect((await swaps('DOICAO')).at(-1)).toMatchObject({ total: 215000, offset: 35000, debt: 0, back: 35000, by: 'DOI_TRU', reason: 'đổi loại khác', paid: [['TM', 180000, 200000]] });
  expect(await returns('DOICAO')).toBe(1);
  await page.keyboard.press('Enter');
  await expect(banner(page)).toHaveCount(0);
});

test('hàng mới chưa đủ bù thì không thanh toán được; đủ đúng giá thì xong không thu tiền; Bỏ phần hoàn thì thành đơn bán thường', async ({ page, request }) => {
  const post = await client(request);
  const sale = await sell(post, 'DOITHAP');
  await open(page, 'DOITHAP', QL);
  await swap(page, sale.sale_no!, '2');
  await scan(page, HANG.khan.barcode);
  await expect(money(page)).toContainText('Hàng bán mới chưa đủ bù phiếu hoàn. Chọn thêm hàng cho đủ, hoặc bấm "Bỏ phần hoàn".');
  const pay = page.getByRole('button', { name: 'Thanh toán', exact: true });
  await expect(pay).toBeDisabled();
  await page.keyboard.press('F7');
  await expect(dialog(page)).toHaveCount(0);
  await row(page, HANG.khan.name).getByRole('button', { name: /^Tăng/ }).click();
  await expect(money(page)).not.toContainText('chưa đủ bù');
  await expect(total(page)).toHaveText('0');
  await page.keyboard.press('F9');
  await expect(dialog(page).locator('.ks-due b')).toHaveText('0');
  await confirm(page).click();
  await expect(page.getByTestId('receipt-exchange')).toHaveText('−70.000');
  expect((await swaps('DOITHAP')).at(-1)).toMatchObject({ total: 70000, offset: 70000, debt: 0, back: 70000, paid: null });
  await page.keyboard.press('Enter');

  const other = await sell(post, 'DOITHAP');
  await swap(page, other.sale_no!, '1');
  await expect(banner(page)).toContainText(`cho phiếu ${other.sale_no} · trừ 35.000`);
  await scan(page, HANG.khan.barcode);
  await banner(page).getByRole('button', { name: 'Bỏ phần hoàn' }).click();
  await expect(banner(page)).toHaveCount(0);
  await expect(total(page)).toHaveText('35.000');
  await page.keyboard.press('F7');
  await confirm(page).click();
  await expect(page.getByTestId('receipt-total')).toHaveText('35.000');
  expect((await swaps('DOITHAP')).at(-1)).toMatchObject({ total: 35000, offset: 0, back: null });
  expect(await returns('DOITHAP')).toBe(1);
});

test('khách quen đổi hàng: đơn mới giữ khách của đơn gốc, ghi nợ phần chênh; mất trả lời rồi gửi lại vẫn một phiếu hoàn, một đơn', async ({ page, request }) => {
  const post = await client(request);
  await post('/api/v1/catalog/partner', { code: 'KH-DOI', name: 'Chị Đổi', phone: '0900000888', kind: 'customer' });
  const sale = await sell(post, 'DOINO', { partner_code: 'KH-DOI' });
  let lost = 0;
  const keys: (string | undefined)[] = [];
  await page.route('**/api/v1/kiot/doi-hang', async (route) => {
    keys.push(route.request().headers()['idempotency-key']);
    if (lost > 0) return route.continue();
    lost = (await route.fetch()).status();
    await route.abort('connectionreset');
  });
  await open(page, 'DOINO', QL);
  await swap(page, sale.sale_no!, '1');
  await expect(page.getByLabel('Mã KH')).toHaveValue('KH-DOI');
  await scan(page, HANG.ta.barcode);
  await expect(total(page)).toHaveText('180.000');
  await page.keyboard.press('F7');
  await dialog(page).getByLabel('Khách đưa').fill('100000');
  await dialog(page).getByRole('button', { name: 'Ghi nợ phần còn thiếu 80.000' }).click();
  await expect(dialog(page).locator('.ks-owe')).toContainText('Chị Đổi');
  await dialog(page).getByRole('button', { name: 'Ghi nợ (Enter)' }).click();
  await expect(page.getByTestId('receipt-debt')).toHaveText('80.000');
  expect(lost).toBe(201);
  expect(new Set(keys).size).toBe(1);
  expect(keys.length).toBe(2);
  expect((await swaps('DOINO')).slice(1)).toMatchObject([{ total: 215000, offset: 35000, debt: 80000, partner: 'KH-DOI', back: 35000, paid: [['TM', 100000, 100000]] }]);
  expect(await returns('DOINO')).toBe(1);
});

test('cửa hàng có QR: đơn đổi hàng vẫn thu phần chênh bằng Chuyển khoản, F8 mở đúng dòng đó; đơn thường thì không có Chuyển khoản', async ({ page, request }) => {
  const sale = await sell(await client(request), 'DOICK'), o = page.getByLabel('Hình thức TT').locator('option');
  await open(page, 'DOICK', QL);
  await expect(o).toHaveText(['Chọn hình thức', 'Tiền mặt (F7)', 'Thẻ', 'Chuyển khoản QR (F8)', 'Đa hình thức (F9)']);
  await swap(page, sale.sale_no!, '1');
  await expect(o).toHaveText(['Chọn hình thức', 'Tiền mặt (F7)', 'Chuyển khoản (F8)', 'Thẻ', 'Chuyển khoản QR', 'Đa hình thức (F9)']);
  await scan(page, HANG.ta.barcode);
  await expect(total(page)).toHaveText('180.000');
  await page.keyboard.press('F8');
  await expect(dialog(page).getByLabel('Số tiền Chuyển khoản', { exact: true })).toHaveValue('180.000');
  await expect(dialog(page).getByRole('checkbox', { name: /QR/ })).toHaveCount(0);
  await confirm(page).click();
  await expect(page.getByTestId('receipt-exchange')).toHaveText('−35.000');
  expect((await swaps('DOICK')).at(-1)).toMatchObject({ total: 215000, offset: 35000, debt: 0, back: 35000, paid: [['CK', 180000, null]] });
});
