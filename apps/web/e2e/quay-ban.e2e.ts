// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:17 PM Johnny Chu - Chu Hoàng Anh] L1-QUAY — E2E quầy bán: giá đổi, nhắc chọn hình thức, đóng / xoá hoá đơn, hàng ngừng bán, tự gửi lại. API + PostgreSQL thật.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, confirm, dialog, itemId, loseReplies, open, receipt, row, scan, spy } from './mau';

const pay = (p: Page) => p.getByRole('button', { name: 'Thanh toán', exact: true });
const method = (p: Page) => p.getByLabel('Hình thức TT');
const total = (p: Page) => p.getByTestId('total');
const price = async (sku: string, unit: string, v: string) => query('UPDATE kiot_gia SET gia = $3 WHERE unit = $2 AND item_id = $1', [await itemId(sku), unit, v]);
/** Bỏ tạm các dòng danh mục, trả về hàm đặt lại nguyên vẹn. */
async function boTam(bang: 'kiot_gia' | 'kiot_hang_ban', item: string) {
  const rows = await query(`DELETE FROM ${bang} t WHERE item_id = $1 RETURNING to_jsonb(t)::text AS r`, [item]);
  expect(rows.length).toBeGreaterThan(0);
  return async () => { for (const x of rows) await query(`INSERT INTO ${bang} SELECT * FROM jsonb_populate_record(NULL::${bang}, $1::jsonb)`, [x.r]); };
}
const orders = async (quay: string) => (await query('SELECT count(*)::int AS n FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = $1', [quay]))[0]!.n;

test('giá danh mục đổi giữa chừng: báo lỗi một lần kèm mã, giỏ mở lại để sửa, giá mới vào giỏ và nêu đúng mã vừa đổi', async ({ page }) => {
  await open(page, 'CAPGIA');
  await scan(page, HANG.ao.barcode, HANG.khan.barcode);
  await expect(total(page)).toContainText('135.000');
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await price(HANG.ao.sku, 'Cái', '120000');
  try {
    await page.keyboard.press('Enter');
    const loi = page.getByRole('alert').filter({ hasText: 'Giá vừa đổi' });
    await expect(loi).toHaveCount(1);
    await expect(loi).toContainText('PRICE_CHANGED');
    await expect(page.getByText('Đã cập nhật giá mới cho 1 mã trong giỏ: AOSOMI', { exact: true })).toBeVisible();
    await expect(row(page, HANG.ao.name)).toContainText('120.000');
    await expect(total(page)).toContainText('155.000');
    expect(await orders('CAPGIA')).toBe(0);
    await row(page, HANG.ao.name).getByRole('button', { name: /^Tăng/ }).click(); // giỏ đã mở khoá
    await expect(total(page)).toContainText('275.000');
    await scan(page, HANG.khan.barcode);
    await expect(page.getByText(/Đã cập nhật giá mới/)).toHaveCount(0);
    await expect(loi).toHaveCount(0);
  } finally { await price(HANG.ao.sku, 'Cái', '100000'); }
});

test('nút Thanh toán đi theo hình thức đang chọn; chưa chọn thì ô viền đỏ và nháy lại mỗi lần bấm', async ({ page }) => {
  await open(page, 'NHACTT');
  await expect(pay(page)).toBeDisabled();
  await expect(pay(page)).toHaveAttribute('title', 'Giỏ hàng trống');
  await scan(page, HANG.khan.barcode);
  await expect(total(page)).toContainText('35.000');
  for (let i = 0; i < 2; i++) {
    await method(page).evaluate((e) => { e.dataset.cu = '1'; });
    await pay(page).click();
    await expect(method(page)).not.toHaveAttribute('data-cu', '1'); // ô dựng lại nên nháy lại từ đầu
    await expect(method(page)).toHaveCSS('animation-name', 'ks-missing');
    await expect(method(page)).toBeFocused();
    await expect(page.getByRole('alert')).toHaveText('Chọn hình thức thanh toán');
  }
  await expect(dialog(page)).toHaveCount(0);
  for (const [value, title] of [['TM', 'Thanh toán tiền mặt'], ['SPLIT', 'Thanh toán nhiều hình thức'], ['CK', 'Thanh toán nhiều hình thức']] as const) {
    await method(page).selectOption(value);
    await expect(page.getByText('Chọn hình thức thanh toán')).toHaveCount(0);
    await pay(page).click();
    await expect(dialog(page)).toContainText(title);
    if (value === 'CK') await expect(dialog(page).getByLabel('Số tiền Chuyển khoản', { exact: true })).toHaveValue(/35\.000/);
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
  }
  await method(page).selectOption('QR');
  await pay(page).click();
  await expect(page.getByTestId('qr')).toBeVisible();
});

test('đóng hoá đơn còn hàng phải xác nhận; còn một hoá đơn hoặc hoá đơn đang gửi thì không có nút đóng; xoá giỏ hỏi lại rồi mới xoá', async ({ page }) => {
  await open(page, 'DONGHD');
  const tabs = page.locator('.ks-tab'), close = (no: number) => page.getByRole('button', { name: `Đóng hoá đơn ${no}`, exact: true });
  await scan(page, HANG.khan.barcode);
  await expect(row(page, HANG.khan.name)).toBeVisible();
  await expect(close(1)).toHaveCount(0);
  await page.getByRole('button', { name: 'Thêm hoá đơn' }).click();
  await scan(page, HANG.ta.barcode);
  await expect(row(page, HANG.ta.name)).toBeVisible();
  await close(2).click();
  await expect(tabs).toHaveCount(2);
  await page.getByRole('button', { name: 'Đóng hoá đơn', exact: true }).click();
  await expect(tabs).toHaveCount(1);
  await expect(row(page, HANG.khan.name)).toBeVisible();
  await page.getByRole('button', { name: 'Xóa giỏ' }).click();
  await expect(page.getByText('Hoá đơn 1 đang có 1 dòng hàng. Thao tác này không hoàn tác được.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(row(page, HANG.khan.name)).toBeVisible();
  await page.getByRole('button', { name: 'Xóa giỏ' }).click();
  await page.getByRole('button', { name: 'Xoá giỏ', exact: true }).click();
  await expect(page.locator('.ks-lines tbody tr')).toHaveCount(0);
  await page.getByRole('button', { name: 'Thêm hoá đơn' }).click();
  const net = await loseReplies(page, 9, true);
  await scan(page, HANG.khan.barcode);
  await expect(total(page)).toContainText('35.000');
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Đang gửi đơn…')).toBeVisible();
  await expect(close(1)).toBeVisible();
  await expect(close(2)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Xóa giỏ' })).toBeDisabled();
  await expect(pay(page)).toBeDisabled();
  await expect(pay(page)).toHaveAttribute('title', 'Hoá đơn đang chờ máy chủ xác nhận');
  await expect.poll(() => net.processed).toBe(1);
});

test('hàng trong giỏ vừa mất thuế suất hoặc mất giá ở ĐVT đang bán: nêu tên hàng, tô đỏ dòng, không thanh toán được', async ({ page }) => {
  await open(page, 'MATGIA');
  await scan(page, HANG.gau.barcode);
  const line = row(page, HANG.gau.name);
  await expect(total(page)).toContainText('60.000');
  const gau = await itemId(HANG.gau.sku), loc = await itemId(HANG.loc.sku);
  const datLaiThue = await boTam('kiot_hang_ban', gau);
  try {
    await line.getByRole('button', { name: /^Tăng/ }).click();
    await expect(page.getByRole('alert')).toContainText('Gấu bông chưa bán được');
    await expect(line).toHaveAttribute('data-bad', 'true');
    await expect(pay(page)).toBeDisabled();
    await page.keyboard.press('F7');
    await expect(dialog(page)).toHaveCount(0);
  } finally { await datLaiThue(); }
  await line.getByRole('button', { name: /^Bỏ/ }).click();
  await scan(page, HANG.loc.barcode);
  await expect(total(page)).toContainText('8.000');
  const datLaiGia = await boTam('kiot_gia', loc); // còn giá Hộp thì Lốc lấy giá quy đổi
  try {
    await row(page, HANG.loc.name).getByLabel(/^Đơn vị tính/).selectOption('Lốc');
    await expect(page.getByRole('alert')).toContainText('Chưa có giá ở cửa hàng: Sữa tươi 180ml (Lốc)');
    await expect(pay(page)).toBeDisabled();
    await expect(pay(page)).toHaveAttribute('title', 'Chưa tính được tiền');
  } finally { await datLaiGia(); }
  expect(await orders('MATGIA')).toBe(0);
});

test('mạng chập chờn: gửi lại sau 0,5 rồi 1 rồi 2 giây cùng một khoá, có câu báo từng lần, chỉ một đơn', async ({ page }) => {
  await open(page, 'GUILAI');
  const at: number[] = [];
  const sent = spy(page);
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/kiot/ban-hang')) at.push(Date.now()); });
  await loseReplies(page, 3);
  await scan(page, HANG.khan.barcode);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  // lượt cuối chỉ hiện vài mili giây nên ghi lại mọi câu đã hiện
  await page.evaluate(() => { const da: string[] = []; Object.assign(window, { da }); new MutationObserver(() => { const x = document.querySelector('.ks-pending')?.textContent; if (x && da.at(-1) !== x) da.push(x); }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { da: string[] }).da)).toEqual(['Đang gửi đơn…', ...[2, 3, 4].map((n) => `Mạng chập chờn, gửi lại lần ${n}…`)]);
  expect(at).toHaveLength(4);
  for (const [i, wait] of [500, 1000, 2000].entries()) { expect(at[i + 1]! - at[i]!).toBeGreaterThanOrEqual(wait - 20); expect(at[i + 1]! - at[i]!).toBeLessThan(wait + 1500); }
  expect(new Set(sent.map((x) => x.key)).size).toBe(1);
  expect(await orders('GUILAI')).toBe(1);
});

test('Toàn cảnh: thu gọn phần đầu, khu thanh toán còn nguyên và bán được; thoát thì đầu trang trở lại', async ({ page }) => {
  await open(page, 'TOANCANH');
  const top = page.locator('.ks-top'), lines = page.locator('.ks-body');
  const before = (await lines.boundingBox())!.y;
  await page.getByRole('button', { name: 'Toàn cảnh', exact: true }).click();
  await expect(top).toBeHidden();
  expect((await lines.boundingBox())!.y).toBeLessThan(before);
  await scan(page, HANG.khan.barcode);
  await expect(total(page)).toContainText('35.000');
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Thoát toàn cảnh' }).click();
  await expect(top).toBeVisible();
});
