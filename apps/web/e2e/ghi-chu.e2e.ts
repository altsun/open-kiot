// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:02 PM Johnny Chu - Chu Hoàng Anh] L1-BAN2 — E2E ghi chú tổng, nguồn bán, đồng hồ, dòng tổng hợp trên API + PostgreSQL thật.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, client, confirm, dialog, loseReplies, open, receipt, row, scan, spyPrint } from './mau';

const saved = (quay: string) => query(`SELECT s.note, s.source_code AS nguon, s.source_name AS ten, s.total::int AS total FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = $1 ORDER BY s.id`, [quay]);
const note = (p: Page) => p.getByRole('textbox', { name: 'Ghi chú tổng', exact: true });
const source = (p: Page) => p.getByLabel('Nguồn bán');
async function payCash(p: Page) {
  await p.keyboard.press('F7');
  await expect(dialog(p)).toContainText('Thanh toán tiền mặt');
  await expect(confirm(p)).toBeEnabled();
  await p.keyboard.press('Enter');
}

test('ghi chú tổng và nguồn bán đi vào đơn, ghi chú in trên bill; ô ghi chú mở rộng; đơn kế tiếp trở về mặc định', async ({ page }) => {
  const printed = await spyPrint(page);
  await open(page, 'GHICHU');
  await expect(source(page)).toHaveValue('GAN_SHOP');
  await expect(source(page).locator('option').first()).toHaveText('Gần shop');
  await source(page).selectOption({ label: 'Zalo' });
  await scan(page, HANG.khan.barcode);
  await expect(row(page, HANG.khan.name)).toHaveCount(1); // máy chủ trả lời lượt quét rồi mới có hàng trong giỏ; tải lại trước đó thì giỏ trống
  await note(page).fill('giao sau 5h');
  await page.getByRole('button', { name: 'Mở rộng', exact: true }).click();
  const big = dialog(page).getByRole('textbox', { name: 'Ghi chú tổng (mở rộng)' });
  await expect(big).toHaveValue('giao sau 5h');
  await page.keyboard.press('F7'); // đang gõ ghi chú thì phím tắt không mở hộp tiền
  await expect(dialog(page)).toHaveCount(1);
  await big.fill('x'.repeat(1005));
  await expect(big).toHaveValue('x'.repeat(1000));
  await expect(dialog(page)).toContainText('1000/1000 ký tự');
  await big.fill('giao sau 5h, gọi trước\n<b>cửa sau</b>');
  await dialog(page).getByRole('button', { name: 'Xong' }).click();
  await expect(note(page)).toHaveValue('giao sau 5h, gọi trước\n<b>cửa sau</b>');
  await page.reload();
  await expect(note(page)).toHaveValue('giao sau 5h, gọi trước\n<b>cửa sau</b>');
  await expect(source(page)).toHaveValue('ZALO');
  await payCash(page);
  await expect(receipt(page)).toBeVisible();
  await expect(page.getByTestId('bill-preview')).toContainText('<b>cửa sau</b>');
  await page.keyboard.press('p');
  await expect.poll(() => printed.length).toBe(1);
  expect(printed[0]!.text).toContain('giao sau 5h, gọi trước');
  await page.keyboard.press('Enter');
  await expect(note(page)).toHaveValue('');
  await expect(source(page)).toHaveValue('GAN_SHOP');
  await scan(page, HANG.khan.barcode);
  await payCash(page);
  await expect(receipt(page)).toBeVisible();
  expect(await saved('GHICHU')).toEqual([{ note: 'giao sau 5h, gọi trước\n<b>cửa sau</b>', nguon: 'ZALO', ten: 'Zalo', total: 35000 }, { note: '', nguon: 'GAN_SHOP', ten: 'Gần shop', total: 35000 }]);
});

test('đơn đang chờ máy chủ trả lời: ghi chú chỉ đọc, nguồn bán khoá', async ({ page }) => {
  const net = await loseReplies(page, 9, true);
  await open(page, 'NGUON');
  await scan(page, HANG.khan.barcode);
  await note(page).fill('đang chờ');
  await payCash(page);
  await expect(page.getByText('Đang gửi đơn…')).toBeVisible();
  await expect(note(page)).toHaveAttribute('readonly', '');
  await expect(note(page)).toHaveValue('đang chờ');
  await expect(source(page)).toBeDisabled();
  await expect.poll(() => net.processed).toBe(1);
});

test('nguồn bán ngừng dùng giữa chừng: máy chủ từ chối, danh sách tải lại, bán lại với nguồn đang dùng', async ({ page }) => {
  await open(page, 'GHICHU');
  await source(page).selectOption('HOTLINE');
  await scan(page, HANG.khan.barcode);
  await expect(page.getByTestId('total')).toHaveText('35.000'); // báo giá xong rồi nguồn mới ngừng dùng
  for (const [i, [code, name, on]] of ([['GAN_SHOP', 'Gần shop', true], ['ZALO', 'Zalo', true], ['HOTLINE', 'Hotline', false]] as const).entries()) {
    await query(`INSERT INTO kiot_nguon_ban (tenant_id, code, name, kind, sort_order, active, created_by, updated_by) VALUES (9001, $1, $2, 'offline', $3, $4, 'e2e', 'e2e')`, [code, name, i * 10, on]);
  }
  try {
    await payCash(page);
    await expect(page.locator('.ks-problem')).toContainText('Nguồn bán "Hotline" đã ngừng dùng');
    await expect(source(page)).toHaveValue('GAN_SHOP');
    await expect(source(page).locator('option')).toHaveText(['Gần shop', 'Zalo']);
    await payCash(page);
    await expect(receipt(page)).toBeVisible();
    expect((await saved('GHICHU')).at(-1)).toMatchObject({ nguon: 'GAN_SHOP' });
  } finally { await query('DELETE FROM kiot_nguon_ban WHERE tenant_id = 9001'); }
});

test('đồng hồ Ngày xuất và ca Sáng / Chiều tự đổi trong 30 giây, không cần tải lại', async ({ page, request }) => {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()), show = day.split('-').reverse().join('/');
  await (await client(request))('/api/v1/kiot/ca/mo', { quay: 'DONGHO', opening_cash: '0' });
  await page.clock.install({ time: new Date(`${day}T11:59:40+07:00`) });
  await open(page, 'DONGHO');
  await expect(page.getByLabel('Ca làm việc')).toHaveAttribute('title', /^Ca mở lúc /);
  await expect(page.getByLabel('Ca làm việc')).toHaveValue('Sáng');
  await expect(page.getByLabel('Ngày xuất')).toHaveValue(`${show} 11:59`);
  await page.clock.fastForward(30_000);
  await expect(page.getByLabel('Ngày xuất')).toHaveValue(`${show} 12:00`);
  await expect(page.getByLabel('Ca làm việc')).toHaveValue('Chiều');
});

test('dòng Tổng hợp: số mã hàng, tổng số lượng gồm quà, tổng chiết khấu, tổng tiền; khung tổng thu gọn và mở lại', async ({ page }) => {
  await open(page, 'TONGHOP', 'quan-ly@vi-du.test');
  await scan(page, HANG.khan.barcode, HANG.khan.barcode, HANG.khan.barcode, HANG.ta.barcode);
  await page.getByLabel(`Chiết khấu tiền ${HANG.ta.name}`).fill('15000');
  await page.keyboard.press('Enter');
  await dialog(page).getByRole('textbox').fill('móp hộp');
  await dialog(page).getByRole('button', { name: 'Lưu' }).click();
  await page.getByRole('button', { name: 'Thêm quà ngoài CTKM' }).click();
  await dialog(page).getByLabel('Hàng tặng').fill(HANG.mu.barcode);
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toContainText(HANG.mu.name);
  await dialog(page).getByLabel(/^Lý do tặng/).fill('khai trương');
  await dialog(page).getByRole('button', { name: 'Thêm quà', exact: true }).click();
  const foot = page.locator('.ks-lines tfoot td');
  await expect(foot).toHaveText(['Tổng hợp', '3 mã hàng', '5', '', '15.000', '305.000', '']);
  const pay = page.getByRole('complementary', { name: 'Thanh toán' });
  await expect(pay.getByTestId('sum-goods')).toHaveText('320.000');
  await expect(pay.getByTestId('sum-discount')).toHaveText('−15.000');
  await expect(pay.getByTestId('total')).toHaveText('305.000');
  await pay.getByRole('button', { name: 'Thu gọn' }).click();
  await expect(pay.getByTestId('sum-goods')).toHaveCount(0);
  await expect(pay.getByTestId('total')).toHaveText('305.000');
  await pay.getByRole('button', { name: 'Xem đủ' }).click();
  await expect(pay.getByTestId('sum-goods')).toHaveText('320.000');
});
