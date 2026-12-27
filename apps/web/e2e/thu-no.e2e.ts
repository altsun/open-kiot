// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:18 PM Johnny Chu - Chu Hoàng Anh] L2-MAN-TIEN — E2E thu nợ một đơn và sửa hình thức khoản đã thu, trên API + PostgreSQL thật; khẳng định về tiền đọc ở CSDL.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, client, dialog, itemId, signIn } from './mau';

async function don(request: APIRequestContext, quay: string, qty: string, tm: string, debt: string) {
  const goi = await client(request);
  return goi('/api/v1/kiot/ban-hang', { quay, lines: [{ line_key: '1', item_id: await itemId(HANG.ao.sku), qty }], payments: tm === '0' ? [] : [{ method: 'TM', amount: tm }], ...(debt === '0' ? {} : { debt, partner_name: 'Cô Nợ', partner_phone: '0933000777' }) });
}
async function mo(p: Page, s: Record<string, string>) {
  await signIn(p);
  await expect(p.getByRole('combobox', { name: 'Quầy', exact: true })).toBeVisible();
  await p.goto(`/#/don-hang/${encodeURIComponent(s.sale_id!)}`);
  await expect(p.getByTestId('order-detail')).toBeVisible();
}
const phieu = (s: Record<string, string>) => query(`SELECT r.method_code AS method, r.amount::int AS amount, r.reference FROM kiot_debt_receipt r JOIN kiot_debt_allocation a ON a.receipt_id = r.id JOIN kiot_sale s ON s.id = a.sale_id WHERE s.doc_ref = $1 ORDER BY r.id`, [s.sale_id]);
const nut = (p: Page, name: string) => dialog(p).last().getByRole('button', { name, exact: true });

test('thu nợ đơn: phải chọn hình thức, không quá số còn nợ; thu một phần rồi để trống là thu hết', async ({ page, request }) => {
  const s = await don(request, 'THUNO', '3', '100000', '200000');
  await mo(page, s);
  await expect(page.getByTestId('debt-remaining')).toHaveText('200.000');
  await nut(page, 'Thu nợ đơn này').click();
  const box = page.getByTestId('collect');
  await box.getByLabel('Số tiền thu').fill('200001');
  await expect(dialog(page).last()).toContainText('Không thu quá số đơn còn nợ (200.000).');
  await expect(nut(page, 'Thu nợ')).toBeDisabled();
  await box.getByLabel('Số tiền thu').fill('50000');
  await nut(page, 'Thu nợ').click();
  await expect(dialog(page).last()).toContainText('Chọn hình thức thanh toán.');
  expect(await phieu(s)).toEqual([]);
  await box.getByRole('radio', { name: 'Chuyển khoản' }).click();
  await box.getByLabel('Mã giao dịch').fill('FT99');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('debt-collected')).toHaveText('50.000');
  await expect(page.getByTestId('debt-remaining')).toHaveText('150.000');
  await expect(page.getByRole('list', { name: 'Các lần thu nợ' })).toContainText('Lan');
  await nut(page, 'Thu nợ đơn này').click();
  await box.getByRole('radio', { name: 'Tiền mặt' }).click();
  await nut(page, 'Thu nợ').click();
  await expect(page.getByTestId('debt-remaining')).toHaveText('0');
  await expect(page.getByRole('button', { name: 'Thu nợ đơn này' })).toHaveCount(0);
  expect(await phieu(s)).toEqual([{ method: 'CK', amount: 50000, reference: 'FT99' }, { method: 'TM', amount: 150000, reference: '' }]);
  await expect(page.getByTestId('order-detail')).toContainText('Ghi nợ');
});

test('máy chủ đã ghi mà trả lời không về: ô nhập khoá, bấm Gửi lại vẫn một phiếu', async ({ page, request }) => {
  const s = await don(request, 'THUNO', '1', '0', '100000');
  await signIn(page);
  await expect(page.getByRole('combobox', { name: 'Quầy', exact: true })).toBeVisible();
  await page.getByRole('combobox', { name: 'Quầy', exact: true }).selectOption('THUNO');
  await page.goto('/#/khach?ma=0933000777');
  await page.getByRole('region', { name: /Cô Nợ/ }).getByRole('button', { name: 'Thu nợ', exact: true }).click();
  await expect(page.getByTestId('collect-remaining')).toHaveText('100.000');
  let lan = 0;
  await page.route('**/api/v1/kiot/thu-no', async (r) => { if (lan++ > 0) return r.continue(); await r.fetch(); await r.abort('connectionreset'); });
  await page.getByTestId('collect').getByRole('radio', { name: 'Thẻ' }).click();
  await nut(page, 'Thu nợ').click();
  await expect(dialog(page).last()).toContainText('phiếu không ghi hai lần');
  await expect(page.getByLabel('Số tiền thu')).toBeDisabled();
  await nut(page, 'Gửi lại').click();
  await expect(page.getByTestId('debt-remaining')).toHaveText('0');
  expect(await phieu(s)).toEqual([{ method: 'POS', amount: 100000, reference: '' }]);
});

test('sửa hình thức: đổi và chia khoản đã thu, lệch thì không lưu được; đơn hiện hình thức mới và nhật ký; ca tính theo hình thức mới, có dòng thu nợ', async ({ page, request }) => {
  const goi = await client(request);
  await goi('/api/v1/kiot/ca/mo', { quay: 'SUAHT', opening_cash: '0' });
  const s = await don(request, 'SUAHT', '3', '200000', '100000');
  await goi('/api/v1/kiot/thu-no', { quay: 'SUAHT', partner_code: '0933000777', sale_id: s.sale_id, payments: [{ method: 'TM', amount: '30000' }, { method: 'CK', amount: '70000' }] });
  await mo(page, s);
  await page.getByRole('button', { name: 'Sửa hình thức Tiền mặt' }).click();
  await page.getByLabel('Hình thức 1').selectOption('CK');
  await page.getByLabel('Số tiền 1').fill('150000');
  await expect(dialog(page).last()).toContainText('Còn lệch 50.000');
  await expect(nut(page, 'Lưu')).toBeDisabled();
  await nut(page, 'Thêm hình thức').click();
  await expect(page.getByLabel('Số tiền 2')).toHaveValue('50.000');
  await page.getByLabel('Lý do').fill('bấm nhầm');
  await nut(page, 'Lưu').click();
  await expect(page.getByTestId('paid-line')).toHaveText([/Chuyển khoản\s*150\.000/, /Tiền mặt\s*50\.000/]);
  await expect(page.getByRole('list', { name: 'Nhật ký sửa hình thức' })).toContainText('Lan: Tiền mặt 200.000 → Chuyển khoản 150.000 + Tiền mặt 50.000 (bấm nhầm)');
  await page.goto('/#/ca');
  await page.getByRole('combobox', { name: 'Quầy', exact: true }).selectOption('SUAHT');
  await expect(page.getByTestId('shift-debt-cash')).toHaveText('30.000');
  await expect(page.getByTestId('shift-expected')).toHaveText('80.000');
  await expect(page.getByTestId('shift-debt-methods')).toContainText('Chuyển khoản70.000');
  await expect(page.getByTestId('shift-debt')).toHaveText('100.000');
});
